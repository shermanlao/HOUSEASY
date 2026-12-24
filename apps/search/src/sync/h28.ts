import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { prisma } from "@/lib/db";
import { extractH28CompanyName } from "@/lib/agent-company-name";
import {
  type AgentContact,
  type ListingMetadata,
  parseListingMetadata,
} from "@/lib/listing-metadata";
import {
  extractH28FilterTags,
  mergeTags,
  parseRegionFromText,
} from "@/lib/h28-tag-extraction";
import {
  applyDistrictInference,
  isUnknownDistrict,
  UNKNOWN_DISTRICT,
} from "@/lib/district-inference";
import {
  buildEstateDistrictIndex,
  type EstateDistrictIndex,
} from "@/lib/estate-district-index";
import { resolveEstateAge } from "@/lib/listing-estate-age";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import { reconcileStoredPsfFields } from "@/lib/listing-psf";
import { repairPriceFromDisplay } from "@/lib/listing-price";
import { parseNearbyPoisFromText } from "@/lib/nearby-poi";
import { refineListingTags } from "@/lib/listing-tag-refine";
import { parseRoomsFromListingText } from "@/lib/listing-rooms";
import {
  normalizeDistrict,
  normalizeEstate,
  parseAreaSqft,
  parseGrossAreaFromText,
  parsePriceToHkd,
  parseRoomsFromText,
  parseSaleableAreaFromText,
} from "@/lib/normalize";
import { normalizeImageUrlLinks } from "@/lib/image-urls";
import {
  formatElapsed,
  getSyncProgressEvery,
  logSync,
  logSyncEvery,
  withSlowStepHeartbeat,
} from "@/lib/sync-progress";
import { isIncrementalSyncMode, type SyncFetchMode } from "@/lib/sync-mode";
import { primaryAgentContactFromHtml } from "@/lib/h28-agent-blocks";
import { normalizeAgentLicense } from "@/lib/ricacorp-agent";
import { getEnvTimeoutMs, promiseWithTimeout } from "@/lib/async-timeout";
import { assertSyncNotAborted } from "@/lib/sync-run-context";
import { enrichAgentWhatsAppForStoredListing } from "@/lib/h28-agent-sibling-whatsapp";
import { fetchWithCompliance } from "./base";

const H28_AGENT_ENRICH_TIMEOUT_MS = getEnvTimeoutMs(
  "H28_AGENT_ENRICH_TIMEOUT_MS",
  120_000
);

export interface ScrapedTransaction {
  estate: string;
  district: string;
  unitLabel: string;
  transactionDate: Date;
  price: number;
  saleableArea: number | null;
  pricePerSqft: number | null;
}

export interface ScrapedListing {
  externalId: string;
  type: "sale" | "rent";
  title: string;
  price: number | null;
  priceDisplay: string;
  district: string;
  estate: string;
  grossArea: number | null;
  saleableArea: number | null;
  rooms: number | null;
  bathrooms: number | null;
  orientation: string | null;
  floorLevel: string | null;
  estateAge: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  pricePerSaleableSqft: number | null;
  pricePerGrossSqft: number | null;
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
  viewCount: number | null;
  tags: string[];
  metadata: ListingMetadata;
  imageUrls: string[];
  detailUrl: string;
  description?: string;
}

const H28_LIST_SOURCES = [
  { type: "sale" as const, path: "buy/apartment" },
  { type: "rent" as const, path: "rent/apartment" },
] as const;

const DEFAULT_MAX_LIST_PAGES = 100;
const DEFAULT_DETAIL_REFRESH_HOURS = 168; // 7 days

let syncEstateDistrictIndex: EstateDistrictIndex | undefined;

function getH28MaxListPages(): number {
  const raw = process.env.H28_MAX_LIST_PAGES;
  if (!raw) return DEFAULT_MAX_LIST_PAGES;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) return DEFAULT_MAX_LIST_PAGES;
  return Math.min(parsed, 500);
}

function getH28DetailRefreshMs(): number {
  const raw = process.env.H28_DETAIL_REFRESH_HOURS;
  const hours = raw ? parseInt(raw, 10) : DEFAULT_DETAIL_REFRESH_HOURS;
  const safe = Number.isNaN(hours) || hours < 0 ? DEFAULT_DETAIL_REFRESH_HOURS : hours;
  return safe * 60 * 60 * 1000;
}

function buildH28ListPageUrl(basePath: string, page: number): string {
  const base = `https://www.28hse.com/${basePath}`;
  return page === 1 ? base : `${base}/page-${page}`;
}

async function loadKnownExternalIds(sourceId: string): Promise<Set<string>> {
  const rows = await prisma.propertyListing.findMany({
    where: { sourceId },
    select: { externalId: true },
  });
  return new Set(rows.map((row) => row.externalId));
}

async function fetchAllH28ListingsForType(
  type: "sale" | "rent",
  basePath: string,
  options: {
    mode: SyncFetchMode;
    knownExternalIds?: Set<string>;
  }
): Promise<{ listings: ScrapedListing[]; pagesFetched: number }> {
  const maxPages = getH28MaxListPages();
  const baseUrl = `https://www.28hse.com/${basePath}`;
  const listings: ScrapedListing[] = [];
  const seen = new Set<string>();
  let pagesFetched = 0;
  const incremental = isIncrementalSyncMode(options.mode);
  const known = options.knownExternalIds;

  const typeLabel = type === "sale" ? "售" : "租";
  logSync(
    "h28",
    `${typeLabel} — fetching list pages (max ${maxPages}, ${options.mode})...`
  );

  for (let page = 1; page <= maxPages; page++) {
    const url = buildH28ListPageUrl(basePath, page);
    const response = await fetchWithCompliance(url);
    const html = await response.text();
    const pageListings = extractListingsFromHtml(html, type, baseUrl);
    pagesFetched++;

    if (!pageListings.length) {
      logSync("h28", `${typeLabel} list page ${page} — empty, stopping pagination`);
      break;
    }

    let newOnPage = 0;
    let newToDbOnPage = 0;
    for (const listing of pageListings) {
      if (incremental && known && !known.has(listing.externalId)) {
        newToDbOnPage++;
      }
      if (seen.has(listing.externalId)) continue;
      seen.add(listing.externalId);
      listings.push(listing);
      newOnPage++;
    }

    const newToDbLabel =
      incremental && known ? `, ${newToDbOnPage} not in DB` : "";
    logSync(
      "h28",
      `${typeLabel} list page ${page}/${maxPages} — ${listings.length} total (+${newOnPage} new${newToDbLabel})`
    );

    if (incremental && known && newToDbOnPage === 0) {
      logSync(
        "h28",
        `${typeLabel} — incremental stop at page ${page} (no new external IDs)`
      );
      break;
    }

    // Full sync: stop when a page repeats IDs only or has very few cards (last page)
    if (!incremental && (newOnPage === 0 || pageListings.length < 5)) {
      logSync("h28", `${typeLabel} — reached last list page at page ${page}`);
      break;
    }
  }

  return { listings, pagesFetched };
}

function shouldRefreshDetail(fetchedAt: Date | null | undefined): boolean {
  if (!fetchedAt) return true;
  return Date.now() - fetchedAt.getTime() >= getH28DetailRefreshMs();
}

function listingFromExistingRecord(
  listData: ScrapedListing,
  existing: {
    title: string;
    grossArea: number | null;
    saleableArea: number | null;
    rooms: number | null;
    bathrooms: number | null;
    orientation: string | null;
    floorLevel: string | null;
    estateAge: number | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    pricePerSaleableSqft: number | null;
    pricePerGrossSqft: number | null;
    postedAt: Date | null;
    sourceUpdatedAt: Date | null;
    viewCount: number | null;
    tags: string;
    metadata: string;
    imageUrls: string;
    description: string | null;
  }
): ScrapedListing {
  let existingTags: string[] = [];
  let existingMetadata: ListingMetadata = {};
  let existingImages: string[] = [];
  try {
    existingTags = JSON.parse(existing.tags) as string[];
  } catch {
    existingTags = [];
  }
  try {
    existingMetadata = JSON.parse(existing.metadata) as ListingMetadata;
  } catch {
    existingMetadata = {};
  }
  try {
    existingImages = JSON.parse(existing.imageUrls) as string[];
  } catch {
    existingImages = [];
  }

  return applyTextFallback({
    ...listData,
    title: listData.title || existing.title,
    grossArea: existing.grossArea,
    saleableArea: listData.saleableArea ?? existing.saleableArea,
    rooms: listData.rooms ?? existing.rooms,
    bathrooms: existing.bathrooms,
    orientation: existing.orientation,
    floorLevel: existing.floorLevel,
    estateAge: existing.estateAge,
    address: existing.address,
    latitude: existing.latitude,
    longitude: existing.longitude,
    pricePerSaleableSqft: existing.pricePerSaleableSqft,
    pricePerGrossSqft: existing.pricePerGrossSqft,
    postedAt: existing.postedAt,
    sourceUpdatedAt: existing.sourceUpdatedAt,
    viewCount: existing.viewCount,
    tags: mergeTags(listData.tags, existingTags),
    metadata: existingMetadata,
    imageUrls: existingImages.length ? existingImages : listData.imageUrls,
    description: existing.description ?? listData.description,
  });
}

function parseRooms(text: string): number | null {
  return parseRoomsFromListingText(text);
}

function parseBathrooms(text: string): number | null {
  const match = text.match(/(\d+)\s*浴室/);
  return match ? parseInt(match[1], 10) : null;
}

function parseSqftPrice(text: string, label: "實用" | "建築"): number | null {
  const pattern =
    label === "實用"
      ? /實用面積[\s\S]*?呎價:\s*@([\d,]+)\s*元/
      : /建築面積[\s\S]*?呎價:\s*@([\d,]+)\s*元/;
  const match = text.match(pattern);
  return match ? parseInt(match[1].replace(/,/g, ""), 10) : null;
}

function parseDateToken(value: string): Date | null {
  const normalized = value.replace(/\//g, "-");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Parse 28Hse 刊登時間 from list card or detail text (relative or absolute). */
function parsePostedAtFromText(text: string, now = new Date()): Date | null {
  const minutes = text.match(/(\d+)\s*分鐘前\s*刊登/);
  if (minutes) {
    const d = new Date(now);
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() - Number(minutes[1]));
    return d;
  }

  const hours = text.match(/(\d+)\s*小時前\s*刊登/);
  if (hours) {
    const d = new Date(now);
    d.setSeconds(0, 0);
    d.setMinutes(0);
    d.setHours(d.getHours() - Number(hours[1]));
    return d;
  }

  const days = text.match(/(\d+)\s*天前\s*刊登/);
  if (days) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - Number(days[1]));
    return d;
  }

  if (/昨天\s*刊登/.test(text)) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - 1);
    return d;
  }

  if (/剛剛\s*刊登/.test(text)) return new Date(now);

  if (/今日\s*刊登/.test(text)) {
    const d = new Date(now);
    d.setSeconds(0, 0);
    return d;
  }

  const labeled = text.match(/刊登[：:]\s*(\d{4}[-/]\d{2}[-/]\d{2})/);
  if (labeled) return parseDateToken(labeled[1]);

  const inline = text.match(/(\d{4}[-/]\d{2}[-/]\d{2})\s*刊登/);
  if (inline) return parseDateToken(inline[1]);

  return null;
}

function uniqueImages(urls: string[], baseUrl?: string): string[] {
  return normalizeImageUrlLinks(urls, baseUrl);
}

function parseListingCard(
  $: cheerio.CheerioAPI,
  item: Element,
  type: "sale" | "rent",
  baseUrl: string
): ScrapedListing | null {
  const $item = $(item);
  const link = $item.find("a.detail_page").first();
  const href = link.attr("href");
  if (!href) return null;

  const idMatch = href.match(/property-(\d+)/);
  if (!idMatch) return null;

  const externalId = idMatch[1];
  const detailUrl = href.startsWith("http")
    ? href
    : new URL(href, baseUrl).toString();

  const header = $item.find(".header.wHoverBlue").text().trim();
  const cardText = $item.text().replace(/\s+/g, " ").trim();

  const locationMatch =
    cardText.match(
      /刊登\s+(\S+)\s+([^|]+?)\s*\|\s*([^實用]+?)(?:實用面積|$)/
    ) ??
    cardText.match(
      /(\S+)\s+([^|]+?)\s*\|\s*([^實用建築]+?)(?:實用面積|建築面積|$)/
    );
  let district = locationMatch?.[1]?.trim() ?? "";
  let estate = locationMatch?.[2]?.trim() ?? "";
  const building = locationMatch?.[3]?.trim() ?? "";
  if (district.includes("刊登") || /^\d/.test(district)) {
    district = "";
    estate = "";
  }

  const priceDisplay =
    cardText.match(/(售|租)\s*\$[\d,]+(?:\s*萬元?)?\+?/)?.[0] ??
    cardText.match(/\$[\d,]+(?:\s*萬元?)?/)?.[0] ??
    "價格面議";

  const saleableMatch = cardText.match(/實用面積[：:]\s*([\d,]+)\s*呎/);
  const grossMatch = cardText.match(/建築面積[：:]\s*([\d,]+)\s*呎/);

  const title = building
    ? `${district} ${estate} | ${building}`.trim()
    : header || cardText.slice(0, 120);

  const cardTags = extractH28FilterTags(cardText);

  return finalizeScrapedListing(
    applyTextFallback({
    externalId,
    type,
    title: title || estate || header,
    price: parsePriceToHkd(priceDisplay, type),
    priceDisplay,
    district: normalizeDistrict(district || UNKNOWN_DISTRICT),
    estate: normalizeEstate(estate || building || "未知屋苑"),
    grossArea: grossMatch ? parseAreaSqft(grossMatch[0]) : null,
    saleableArea: saleableMatch ? parseAreaSqft(saleableMatch[0]) : null,
    rooms: parseRooms(cardText),
    bathrooms: parseBathrooms(cardText),
    orientation: null,
    floorLevel: null,
    estateAge: null,
    address: null,
    latitude: null,
    longitude: null,
    pricePerSaleableSqft: null,
    pricePerGrossSqft: null,
    postedAt: parsePostedAtFromText(cardText),
    sourceUpdatedAt: null,
    viewCount: null,
    tags: cardTags,
    metadata: {},
    imageUrls: [],
    detailUrl,
    description: header || cardText.slice(0, 300),
    })
  );
}

function preferKnownDistrict(
  primary?: string,
  secondary?: string
): string {
  if (primary && !isUnknownDistrict(primary)) return normalizeDistrict(primary);
  if (secondary && !isUnknownDistrict(secondary)) return normalizeDistrict(secondary);
  return normalizeDistrict(primary || secondary || UNKNOWN_DISTRICT);
}

function finalizeScrapedListing(listing: ScrapedListing): ScrapedListing {
  const enriched = applyDistrictInference({
    ...listing,
    metadata: listing.metadata,
    tags: listing.tags,
    estateDistrictHints: syncEstateDistrictIndex?.uniqueHints,
    ambiguousEstates: syncEstateDistrictIndex?.ambiguousEstates,
  });
  const type = listing.type;
  const price = repairPriceFromDisplay(
    type,
    listing.price,
    listing.priceDisplay,
    listing.title
  );
  const tags = refineListingTags({
    tags: enriched.tags ?? [],
    orientation: enriched.orientation,
    floorLevel: enriched.floorLevel,
  });
  const metadata = { ...(enriched.metadata ?? {}) } as ListingMetadata;
  const mtrWalk = nearestMtrWalkMinutesFromPois(metadata.nearbyPois);
  if (mtrWalk != null) metadata.nearestMtrWalkMinutes = mtrWalk;

  const withCore = {
    ...enriched,
    type,
    price,
    tags,
    metadata,
    estateAge: resolveEstateAge({
      estateAge: enriched.estateAge,
      title: enriched.title,
      description: enriched.description,
    }),
  };

  const reconciled = reconcileStoredPsfFields(withCore);
  return { ...reconciled, metadata };
}

function extractListingsFromHtml(
  html: string,
  type: "sale" | "rent",
  baseUrl: string
): ScrapedListing[] {
  const $ = cheerio.load(html);
  const listings: ScrapedListing[] = [];
  const seen = new Set<string>();

  $(".item.property_item").each((_, el) => {
    const listing = parseListingCard($, el, type, baseUrl);
    if (!listing || seen.has(listing.externalId)) return;
    seen.add(listing.externalId);
    listings.push(listing);
  });

  return listings;
}

function parseNearbyPois(bodyText: string): ListingMetadata["nearbyPois"] {
  return parseNearbyPoisFromText(bodyText);
}

function parseEstateProfile(bodyText: string): ListingMetadata["estateProfile"] {
  const completionYear = bodyText.match(/入伙日期\s*(\d{4})/)?.[1];
  const summary = bodyText.match(/屋苑簡介\s*([^單位數目]+)/)?.[1]?.trim();
  const unitCount = bodyText.match(/單位數目\s*([\d,]+個)/)?.[1];
  const carparkCount = bodyText.match(/車位\s*([\d,]+個)/)?.[1];
  const blockCount = bodyText.match(/大廈座數\s*([\d,]+座)/)?.[1];
  const developer = bodyText.match(/發展商\s*([^\s]+)/)?.[1];

  if (!completionYear && !summary && !unitCount) return undefined;

  return {
    completionYear,
    summary: summary?.slice(0, 300),
    unitCount,
    carparkCount,
    blockCount,
    developer,
  };
}

function parseSchoolNets($: cheerio.CheerioAPI): ListingMetadata["schoolNets"] {
  const nets: NonNullable<ListingMetadata["schoolNets"]> = [];

  $("a[href*='schoolnet']").each((_, el) => {
    const label = $(el).text().replace(/\s+/g, " ").trim();
    const url = $(el).attr("href");
    if (!label || label === "相關樓盤" || label === "校網" || !label.includes("校網")) {
      return;
    }
    nets.push({
      label,
      url: url?.startsWith("http") ? url : url ? `https://www.28hse.com${url}` : undefined,
    });
  });

  return nets.length ? nets.slice(0, 4) : undefined;
}

function parseAgentMetadata(
  $: cheerio.CheerioAPI,
  html: string
): Pick<ListingMetadata, "agentCompany" | "agentContact" | "propertyRefNo"> {
  const bodyText = $("body").text().replace(/\s+/g, " ");
  const propertyRefNo =
    bodyText.match(/物業編號:\s*([A-Z0-9]+)/)?.[1] ?? undefined;

  const companyName = extractH28CompanyName($, bodyText);

  const companyAddress = bodyText.match(/公司地址:\s*([^公司牌照]+)/)?.[1]?.trim();
  const companyLicense = bodyText.match(/公司牌照號碼[：:]\s*([SE]-\d+)/i)?.[1];
  const companyUrl = $("a[href*='/agent/']").first().attr("href");

  const contactHeading = $("h4")
    .filter((_, el) => !$(el).text().includes("地產代理公司"))
    .last()
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .split("卡片")[0]
    .trim();

  const contactLicenseRaw = (() => {
    const blocks = bodyText.split(/代理個人牌照號碼[：:]/i);
    const tail = blocks[blocks.length - 1] ?? "";
    return tail.match(/^\s*([SE]-\d+)/i)?.[1];
  })();
  const contactLicense = contactLicenseRaw
    ? normalizeAgentLicense(contactLicenseRaw) ?? undefined
    : undefined;
  const phone =
    $("a[href^='tel:']").first().attr("href")?.replace("tel:", "") ??
    $("[attr1][class*='phone'], .phone, .tel").first().attr("attr1") ??
    bodyText.match(/(?:電話|致電)\s*([\d\s-]{8,})/)?.[1]?.trim();

  const whatsappText =
    $("[wechat_word]").first().attr("wechat_word") ??
    html.match(/wechat_word="([^"]+)"/)?.[1];

  const agentCompany =
    companyName || companyAddress || companyLicense
      ? {
          name: companyName || undefined,
          address: companyAddress,
          license: companyLicense,
          url: companyUrl?.startsWith("http")
            ? companyUrl
            : companyUrl
              ? `https://www.28hse.com${companyUrl}`
              : undefined,
        }
      : undefined;

  let agentContact: AgentContact | undefined =
    contactHeading || phone || whatsappText
      ? {
          name: contactHeading || undefined,
          license: contactLicense,
          phone,
          whatsappText,
        }
      : undefined;

  agentContact = primaryAgentContactFromHtml(html, agentContact);

  return { propertyRefNo, agentCompany, agentContact };
}

export function parseEstateTransactionsFromDetailHtml(
  html: string,
  estate: string,
  district: string
): ScrapedTransaction[] {
  const $ = cheerio.load(html);
  const transactions: ScrapedTransaction[] = [];

  $("table tr").each((_, row) => {
    const text = $(row).text().replace(/\s+/g, " ").trim();
    if (!text.includes("成交") && !text.includes("註冊")) return;

    const unitMatch = text.match(
      /(第[一二三四五六七八九十\d]+期[^|]*?\d+樓[^|]*?室|[^|]{3,40}室)/
    );
    const dateMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
    const priceMatch = text.match(/\$\s*([\d,]+)\s*萬元/);
    const areaMatch = text.match(/實([\d,]+)呎|建([\d,]+)呎/);
    const sqftMatch = text.match(/@\s*\$?\s*([\d,]+)/);

    if (!dateMatch || !priceMatch) return;

    const saleableArea = areaMatch
      ? parseInt((areaMatch[1] ?? areaMatch[2]).replace(/,/g, ""), 10)
      : null;
    const price = Math.round(parseFloat(priceMatch[1].replace(/,/g, "")) * 10000);

    transactions.push({
      estate,
      district,
      unitLabel: unitMatch?.[1]?.trim() ?? estate,
      transactionDate: new Date(dateMatch[1]),
      price,
      saleableArea,
      pricePerSqft: sqftMatch
        ? parseInt(sqftMatch[1].replace(/,/g, ""), 10)
        : null,
    });
  });

  return transactions.slice(0, 10);
}

export function parseH28DetailHtml(
  html: string,
  type: "sale" | "rent"
): Partial<ScrapedListing> {
  const $ = cheerio.load(html);
  const bodyText = $("body").text().replace(/\s+/g, " ");

  let jsonLdName = "";
  let jsonLdDescription = "";
  const imageUrls: string[] = [];

  $("script[type='application/ld+json']").each((_, el) => {
    try {
      const data = JSON.parse($(el).html() || "");
      if (data["@type"] === "ItemPage") {
        jsonLdName = (data.name || "").replace(/\n/g, " ").trim();
        jsonLdDescription = (data.description || "").trim();
        for (const img of data.image || []) {
          if (typeof img === "string") imageUrls.push(img);
          else if (img?.url) imageUrls.push(img.url);
          else if (img?.contentUrl) imageUrls.push(img.contentUrl);
        }
      }
      if (data["@type"] === "ImageGallery") {
        for (const img of data.image || []) {
          if (img?.contentUrl) imageUrls.push(img.contentUrl);
          else if (img?.url) imageUrls.push(img.url);
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  const metaDesc = $('meta[name="description"]').attr("content")?.trim() ?? "";
  const priceDisplay =
    bodyText.match(/(售|租)\s*\$[\d,]+(?:\s*萬元?)?\+?/)?.[0] ?? undefined;

  const saleableMatch = bodyText.match(/實用面積\s*([\d,]+)\s*平方呎/);
  const grossMatch = bodyText.match(/建築面積\s*([\d,]+)\s*平方呎/);
  const regionDistrictMatch = bodyText.match(
    /地區屋苑\s+(\S+)\s+(香港島|港島|九龍|新界|離島)\s+(\S+)/
  );
  const estate = regionDistrictMatch?.[1]?.trim();
  const rawRegion = regionDistrictMatch?.[2]?.trim();
  const district = regionDistrictMatch?.[3]?.trim();
  const region =
    rawRegion === "港島" ? "香港島" : rawRegion ?? parseRegionFromText(bodyText);
  const unitMatch = bodyText.match(/座數及單位:\s*([^屋苑查看]+)/);
  const unit = unitMatch?.[1]?.trim();
  const title = unit || jsonLdName.split(/\s{2,}/).slice(1).join(" ").trim() || metaDesc;

  const coordMatch = html.match(/initNearbyMap\(([\d.]+),\s*([\d.]+)\)/);

  const agentMeta = parseAgentMetadata($, html);
  const estateDetailUrl = $("a[href*='/estate/detail/']").first().attr("href");

  const kitchenType =
    bodyText.match(/廚房類型\s*(梗廚|開放式廚房|沒有廚房)/)?.[1] ??
    (bodyText.includes("梗廚") ? "梗廚" : undefined);
  const cookingMode = bodyText.includes("明火煮食") ? "明火煮食" : undefined;

  const metadata: ListingMetadata = {
    ...agentMeta,
    region,
    kitchenType,
    cookingMode,
    schoolNets: parseSchoolNets($),
    estateProfile: parseEstateProfile(bodyText),
    nearbyPois: parseNearbyPois(bodyText),
    estateDetailUrl: estateDetailUrl?.startsWith("http")
      ? estateDetailUrl
      : estateDetailUrl
        ? `https://www.28hse.com${estateDetailUrl}`
        : undefined,
  };

  const orientation =
    bodyText.match(/座向(?:\(客廳\))?\s*([東西南北]+)/)?.[1] ?? undefined;
  const floorLevel = bodyText.match(/單位樓層\s*(\S+)/)?.[1] ?? undefined;

  const tags = extractH28FilterTags(bodyText, metadata, {
    orientation,
    floorLevel,
  });

  return {
    title: title || jsonLdName || metaDesc,
    price: priceDisplay ? parsePriceToHkd(priceDisplay, type) : undefined,
    priceDisplay,
    district: district ? normalizeDistrict(district) : undefined,
    estate: estate ? normalizeEstate(estate) : undefined,
    grossArea: grossMatch ? parseAreaSqft(`${grossMatch[1]} 呎`) : undefined,
    saleableArea: saleableMatch
      ? parseAreaSqft(`${saleableMatch[1]} 呎`)
      : undefined,
    rooms: parseRooms(metaDesc || bodyText) ?? undefined,
    bathrooms: parseBathrooms(bodyText) ?? undefined,
    orientation,
    floorLevel,
    estateAge: bodyText.match(/屋苑樓齡:\s*(\d+)\s*年/)?.[1]
      ? parseInt(bodyText.match(/屋苑樓齡:\s*(\d+)\s*年/)![1], 10)
      : undefined,
    address: bodyText.match(/物業地址\s*(\S+)/)?.[1] ?? undefined,
    latitude: coordMatch ? parseFloat(coordMatch[1]) : undefined,
    longitude: coordMatch ? parseFloat(coordMatch[2]) : undefined,
    pricePerSaleableSqft: parseSqftPrice(bodyText, "實用") ?? undefined,
    pricePerGrossSqft: parseSqftPrice(bodyText, "建築") ?? undefined,
    postedAt:
      parsePostedAtFromText(bodyText) ??
      (bodyText.match(/刊登:(\d{4}[-/]\d{2}[-/]\d{2})/)?.[1]
        ? parseDateToken(bodyText.match(/刊登:(\d{4}[-/]\d{2}[-/]\d{2})/)![1])
        : undefined),
    sourceUpdatedAt: bodyText.match(/更新:(\d{4}[-/]\d{2}[-/]\d{2})/)?.[1]
      ? parseDateToken(bodyText.match(/更新:(\d{4}[-/]\d{2}[-/]\d{2})/)![1])
      : undefined,
    viewCount: bodyText.match(/瀏覽人次#(\d+)/)?.[1]
      ? parseInt(bodyText.match(/瀏覽人次#(\d+)/)![1], 10)
      : undefined,
    tags: tags.length ? tags : undefined,
    metadata: Object.keys(metadata).length ? metadata : undefined,
    imageUrls: uniqueImages(imageUrls, "https://www.28hse.com").length
      ? uniqueImages(imageUrls, "https://www.28hse.com")
      : undefined,
    description: jsonLdDescription || metaDesc || undefined,
    type,
  };
}

function applyTextFallback(listing: ScrapedListing): ScrapedListing {
  const text = `${listing.title} ${listing.description ?? ""}`;
  return {
    ...listing,
    saleableArea:
      listing.saleableArea ?? parseSaleableAreaFromText(text),
    grossArea: listing.grossArea ?? parseGrossAreaFromText(text),
    rooms: listing.rooms ?? parseRoomsFromText(text),
    bathrooms: listing.bathrooms ?? parseBathrooms(text),
  };
}

function mergeListing(
  listData: ScrapedListing,
  detailData: Partial<ScrapedListing>
): ScrapedListing {
  const merged: ScrapedListing = {
    externalId: listData.externalId,
    type: listData.type,
    title: detailData.title || listData.title,
    price: detailData.price ?? listData.price,
    priceDisplay: detailData.priceDisplay || listData.priceDisplay,
    district: preferKnownDistrict(detailData.district, listData.district),
    estate: detailData.estate || listData.estate,
    grossArea: detailData.grossArea ?? listData.grossArea,
    saleableArea: detailData.saleableArea ?? listData.saleableArea,
    rooms: detailData.rooms ?? listData.rooms,
    bathrooms: detailData.bathrooms ?? listData.bathrooms,
    orientation: detailData.orientation ?? listData.orientation,
    floorLevel: detailData.floorLevel ?? listData.floorLevel,
    estateAge: detailData.estateAge ?? listData.estateAge,
    address: detailData.address ?? listData.address,
    latitude: detailData.latitude ?? listData.latitude,
    longitude: detailData.longitude ?? listData.longitude,
    pricePerSaleableSqft:
      detailData.pricePerSaleableSqft ?? listData.pricePerSaleableSqft,
    pricePerGrossSqft:
      detailData.pricePerGrossSqft ?? listData.pricePerGrossSqft,
    postedAt: listData.postedAt ?? detailData.postedAt ?? listData.sourceUpdatedAt,
    sourceUpdatedAt: detailData.sourceUpdatedAt ?? listData.sourceUpdatedAt,
    viewCount: detailData.viewCount ?? listData.viewCount,
    tags: mergeTags(listData.tags, detailData.tags),
    metadata: { ...listData.metadata, ...detailData.metadata },
    imageUrls: detailData.imageUrls?.length
      ? detailData.imageUrls
      : listData.imageUrls,
    detailUrl: listData.detailUrl,
    description: detailData.description || listData.description,
  };

  return finalizeScrapedListing(applyTextFallback(merged));
}

function listingToDbData(
  listing: ScrapedListing,
  now: Date,
  options?: { preserveFetchedAt?: Date | null }
) {
  return {
    externalId: listing.externalId,
    type: listing.type,
    title: listing.title,
    price: listing.price,
    priceDisplay: listing.priceDisplay,
    district: listing.district,
    estate: listing.estate,
    grossArea: listing.grossArea,
    saleableArea: listing.saleableArea,
    rooms: listing.rooms,
    bathrooms: listing.bathrooms,
    orientation: listing.orientation,
    floorLevel: listing.floorLevel,
    estateAge: listing.estateAge,
    address: listing.address,
    latitude: listing.latitude,
    longitude: listing.longitude,
    pricePerSaleableSqft: listing.pricePerSaleableSqft,
    pricePerGrossSqft: listing.pricePerGrossSqft,
    postedAt: listing.postedAt,
    sourceUpdatedAt: listing.sourceUpdatedAt,
    viewCount: listing.viewCount,
    tags: JSON.stringify(listing.tags ?? []),
    metadata: JSON.stringify(listing.metadata ?? {}),
    propertyRefNo: listing.metadata?.propertyRefNo?.trim() || null,
    // Links only — image files are NOT downloaded or stored locally
    imageUrls: JSON.stringify(
      normalizeImageUrlLinks(listing.imageUrls ?? [], listing.detailUrl)
    ),
    detailUrl: listing.detailUrl,
    description: listing.description,
    updatedAt: now,
    fetchedAt: options?.preserveFetchedAt ?? now,
  };
}

async function upsertEstateTransactions(
  transactions: ScrapedTransaction[],
  sourceId: string,
  now: Date
) {
  if (!transactions.length) return;

  const estate = transactions[0].estate;
  await prisma.marketTransaction.deleteMany({
    where: { sourceId, estate },
  });

  for (const tx of transactions) {
    await prisma.marketTransaction.create({
      data: {
        sourceId,
        estate: tx.estate,
        district: tx.district,
        transactionDate: tx.transactionDate,
        price: tx.price,
        saleableArea: tx.saleableArea,
        pricePerSqft: tx.pricePerSqft,
        fetchedAt: now,
      },
    });
  }
}

export async function syncH28Listings(
  mode: SyncFetchMode = "full"
): Promise<number> {
  const sourceId = "28hse";
  const startedAt = new Date();
  const progressEveryBase = getSyncProgressEvery("H28_SYNC_PROGRESS_EVERY", 25);
  let total = 0;
  let listCount = 0;
  let pagesFetched = 0;
  let detailFetches = 0;
  let detailSkipped = 0;

  try {
    syncEstateDistrictIndex = buildEstateDistrictIndex(
      await prisma.propertyListing.findMany({
        where: {
          district: { not: UNKNOWN_DISTRICT },
          NOT: { metadata: { contains: '"districtInferred":true' } },
        },
        select: { estate: true, district: true, metadata: true },
      })
    );

    const allListings: ScrapedListing[] = [];
    const knownExternalIds = isIncrementalSyncMode(mode)
      ? await loadKnownExternalIds(sourceId)
      : undefined;

    logSync(
      "h28",
      `Phase 1/2 — collecting listing IDs from list pages (${mode})...`
    );
    for (const source of H28_LIST_SOURCES) {
      const result = await fetchAllH28ListingsForType(source.type, source.path, {
        mode,
        knownExternalIds,
      });
      allListings.push(...result.listings);
      pagesFetched += result.pagesFetched;
    }
    listCount = allListings.length;
    logSync(
      "h28",
      `Phase 1/2 complete — ${listCount} listings from ${pagesFetched} pages`
    );

    const now = new Date();
    const phase2StartedAt = Date.now();
    logSync(
      "h28",
      `Phase 2/2 — upserting ${listCount} listings (detail refresh where stale)...`
    );

    for (const listing of allListings) {
      assertSyncNotAborted();

      const existing = await prisma.propertyListing.findUnique({
        where: {
          sourceId_externalId: {
            sourceId,
            externalId: listing.externalId,
          },
        },
      });

      let enriched = listing;
      const refreshDetail = shouldRefreshDetail(existing?.fetchedAt);

      if (existing && !refreshDetail) {
        detailSkipped++;
        enriched = listingFromExistingRecord(listing, existing);
      } else {
        try {
          detailFetches++;
          const detailResponse = await withSlowStepHeartbeat(
            "h28",
            `detail ${listing.externalId} (${total + 1}/${listCount})`,
            () => fetchWithCompliance(listing.detailUrl)
          );
          const detailHtml = await detailResponse.text();
          const detailData = parseH28DetailHtml(detailHtml, listing.type);
          if (detailData.metadata?.agentContact || existing?.metadata) {
            const storedContact = parseListingMetadata(existing?.metadata)
              .agentContact;
            const agentContact = await promiseWithTimeout(
              enrichAgentWhatsAppForStoredListing({
                html: detailHtml,
                externalId: listing.externalId,
                type: listing.type,
                storedContact,
                parsedContact: detailData.metadata?.agentContact,
                listingId: existing?.id ?? "",
              }),
              H28_AGENT_ENRICH_TIMEOUT_MS,
              `28Hse agent enrich ${listing.externalId}`
            ).catch(() => storedContact ?? detailData.metadata?.agentContact ?? {});
            detailData.metadata = {
              ...detailData.metadata,
              agentContact,
            };
          }
          enriched = mergeListing(listing, detailData);

          const transactions = parseEstateTransactionsFromDetailHtml(
            detailHtml,
            enriched.estate,
            enriched.district
          );
          if (transactions.length) {
            await upsertEstateTransactions(transactions, sourceId, now);
          }
        } catch {
          // Keep list-page data when detail fetch fails
          if (existing) {
            enriched = listingFromExistingRecord(listing, existing);
          }
        }
      }

      const preserveFetchedAt =
        existing && !refreshDetail ? existing.fetchedAt : undefined;
      const data = listingToDbData(enriched, now, { preserveFetchedAt });

      await prisma.propertyListing.upsert({
        where: {
          sourceId_externalId: {
            sourceId,
            externalId: enriched.externalId,
          },
        },
        create: { ...data, sourceId },
        update: data,
      });
      total++;
      const progressStep =
        detailFetches > detailSkipped + 50
          ? Math.min(progressEveryBase, 10)
          : progressEveryBase;
      logSyncEvery(
        "h28",
        total,
        listCount,
        `${detailFetches} detail fetches, ${detailSkipped} cache hits`,
        progressStep,
        phase2StartedAt
      );
    }

    await prisma.dataSource.update({
      where: { id: sourceId },
      data: { lastSyncAt: now },
    });

    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "success",
        message:
          `Synced ${total} listings (${mode}) from ${pagesFetched} list pages ` +
          `(${listCount} discovered, ${detailFetches} detail fetches)`,
        itemCount: total,
        startedAt,
        endedAt: new Date(),
      },
    });

    logSync(
      "h28",
      `Done — ${total} upserted in ${formatElapsed(Date.now() - startedAt.getTime())} ` +
        `(${mode}, ${listCount} from ${pagesFetched} pages, ${detailFetches} detail fetches, ` +
        `${detailSkipped} cache hits, max pages: ${getH28MaxListPages()})`
    );

    return total;
  } catch (error) {
    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "error",
        message: error instanceof Error ? error.message : "Unknown error",
        itemCount: total,
        startedAt,
        endedAt: new Date(),
      },
    });
    throw error;
  }
}

export { listingToDbData, mergeListing };
