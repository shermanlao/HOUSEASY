import { DISTRICT_TO_REGION, getRegionForDistrict } from "@/lib/hk-regions";
import { normalizeDistrict, normalizeEstate } from "@/lib/normalize";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { H28_SCHOOL_NET_PATTERN } from "@/lib/h28-filter-vocabulary";
import type { H28Region } from "@/lib/h28-filter-vocabulary";
import {
  GENERIC_ESTATE_LABELS,
  type EstateDistrictIndex,
} from "@/lib/estate-district-index";
import {
  matchDistrictCandidatesInText,
  schoolNetNumber,
  schoolNetMacroArea,
  containsDistrictToken,
  SCHOOL_NET_CANDIDATES,
} from "@/lib/school-net-districts";

export const UNKNOWN_DISTRICT = "未知地區";
export const UNKNOWN_ESTATE = "未知屋苑";

export type EstateDistrictHints = ReadonlyMap<string, string>;

export { buildEstateDistrictHints, buildEstateDistrictIndex } from "@/lib/estate-district-index";

const DISTRICT_NAMES_LONGEST_FIRST = Object.keys(DISTRICT_TO_REGION).sort(
  (a, b) => b.length - a.length
);

const MACRO_DISTRICT_LABELS = new Set([
  "九龍",
  "港島",
  "新界",
  "新界東",
  "新界西",
  "香港島",
  "離島",
]);

const LEADING_ESTATE_TITLE =
  /^([\u4e00-\u9fa5]{2,16}(?:苑|園|邨|閣|中心|豪園|山莊|城|廣場|居|臺|台|軒|邸|花園|新邨|峰|灣|庭))(?:\s|,|，|·|$)/;

const ENGLISH_DISTRICT_ALIASES: Record<string, string> = {
  "yuen long": "元朗",
  "tuen mun": "屯門",
  "sha tin": "沙田",
  "tai po": "大埔",
  "tsing yi": "青衣",
  "tseung kwan o": "將軍澳",
  "tung chung": "東涌",
};

export function isUnknownDistrict(district: string | null | undefined): boolean {
  const d = district?.trim();
  return !d || d === UNKNOWN_DISTRICT || d === "香港";
}

export function isUnknownEstate(estate: string | null | undefined): boolean {
  const e = estate?.trim();
  return !e || e === UNKNOWN_ESTATE;
}

function macroLabelToRegion(label: string): H28Region | undefined {
  if (label === "港島" || label === "香港島") return "香港島";
  if (label === "九龍") return "九龍";
  if (label === "新界" || label === "新界東" || label === "新界西") return "新界";
  if (label === "離島") return "離島";
  return undefined;
}

/** Place names in travel / view / transport copy are not location claims. */
export function isDistrictInMarketingContext(
  text: string,
  district: string,
  startIndex: number
): boolean {
  const before = text.slice(Math.max(0, startIndex - 16), startIndex);
  const afterStart = startIndex + district.length;
  const after = text.slice(afterStart, afterStart + 16);
  const joined = `${before}§${after}`;

  if (/^(?:海景|山景|園景|河景|全海|臨海)(?:$|[\s,，])/.test(after)) return true;
  if (/^開揚(?:$|[\s,，])/.test(after)) return true;
  if (/海景|山景|園景|河景|全海|臨海/.test(joined) && !/景觀開揚/.test(after)) return true;
  if (/\d+\s*分鐘/.test(before)) return true;
  if (/直達|到站|專員|邨巴|巴士|港鐵|地鐵/.test(joined)) return true;
  if (
    /交通/.test(joined) &&
    (/\d+\s*分鐘/.test(joined) || /(?:出|到|往).{0,8}交通/.test(joined))
  ) {
    return true;
  }
  if (/近(?:機場|海|碼頭|口岸)/.test(before)) return true;
  if (/(?:出|到|往)/.test(before) && /站/.test(after)) return true;
  if (/(?:出|往)/.test(before)) return true;
  if (/專營|主營|分行|團隊|尊營|營業|服務範圍|服務區域|一手樓|二手樓|代理公司|地產經驗/.test(joined)) {
    return true;
  }
  if (/\d{2,4}[A-Z]?\s*$/.test(before)) return true;
  if (/^校網/.test(after)) return true;
  if (/主區/.test(after)) return true;
  if (/[-－]\s*$/.test(before) && /[-－]/.test(after)) return true;
  if (/>|生活圈|生活圈/.test(joined)) return true;
  return false;
}

/** Agent copy in description — not used for district inference. */
export function descriptionLooksLikeAgentBoilerplate(
  description: string | null | undefined
): boolean {
  if (!description?.trim()) return false;
  return /專營|主營|分行位置|分行地址|分行[：:]|分行$|團隊|尊營|服務範圍|服務區域|主要代理區域|代理區域|一手樓|二手樓|代理公司|地產經驗|巴士路線|路線：|校網服務|奧運主區|主區租|主區售|\d{2,4}[A-Z]?(?:\s*[-－]|\s+[\u4e00-\u9fa5]{2,8}\s*[-－])/.test(
    description
  );
}

/** 校網短句可參與與標題地區矛盾檢查，但不用整段描述做校網配對。 */
function descriptionSchoolNetSnippet(description: string | null | undefined): string {
  if (!description?.trim()) return "";
  return [...description.matchAll(/\d{1,2}校網[^，。；;\n]{0,40}/g)]
    .map((m) => m[0])
    .join(" ");
}

function splitTitleSegments(title: string): string[] {
  return title.split(/[|｜]/).map((p) => p.trim());
}

/**
 * Street names that borrow another district's name (太子道東 → 太子 is not the area).
 * Same-district roads (康城路, 荔枝角道, 灣仔道) are not treated as misleading.
 */
export function isDistrictEmbeddedInStreetName(
  text: string,
  district: string,
  startIndex: number
): boolean {
  const after = text.slice(startIndex + district.length, startIndex + district.length + 8);
  if (/^段/.test(after)) return false;
  switch (district) {
    case "太子":
      return /^道/.test(after) || /^站/.test(after);
    case "銅鑼灣":
      return /^山[道街]|^山路/.test(after);
    case "大埔":
      return /^道/.test(after) || /^公路/.test(after);
    case "天后":
      return /^廟道/.test(after);
    case "啟德":
      return /^道/.test(after);
    case "元朗":
      return /^青山公路/.test(after);
    default:
      return false;
  }
}

const ADDRESS_STREET_DISTRICT_HINTS: ReadonlyArray<{
  pattern: RegExp;
  district: string;
}> = [
  { pattern: /書局街/, district: "北角" },
  { pattern: /英皇道/, district: "北角" },
  { pattern: /承豐道/, district: "啟德" },
  { pattern: /興芳路/, district: "葵芳" },
  { pattern: /永豐街/, district: "灣仔" },
  { pattern: /西灣河街/, district: "西灣河" },
  { pattern: /筲箕灣道/, district: "筲箕灣" },
  { pattern: /北角道/, district: "北角" },
  { pattern: /馬寶道/, district: "北角" },
  { pattern: /清華街/, district: "北角" },
  { pattern: /西洋菜南街/, district: "旺角" },
  { pattern: /堡壘街/, district: "炮台山" },
  { pattern: /軒尼詩道|庄士敦道/, district: "灣仔" },
  { pattern: /銅鑼灣道/, district: "銅鑼灣" },
  { pattern: /譚臣道/, district: "灣仔" },
  { pattern: /珀麗路/, district: "馬灣" },
  { pattern: /順寧道/, district: "長沙灣" },
  { pattern: /月華街/, district: "觀塘" },
  { pattern: /海壇街/, district: "深水埗" },
  { pattern: /恆安街/, district: "觀塘" },
  { pattern: /沐泰街/, district: "啟德" },
  { pattern: /沐寧街/, district: "啟德" },
  { pattern: /創新路/, district: "白石角" },
  { pattern: /金巴利道|近金巴利道/, district: "尖沙咀" },
  { pattern: /馬頭角道/, district: "土瓜灣" },
  { pattern: /賈炳達道/, district: "九龍城" },
  { pattern: /慶東街|迎康街/, district: "東涌" },
  { pattern: /舊墟直街|馬窩路/, district: "大埔" },
  { pattern: /樂翠街/, district: "屯門" },
  { pattern: /常盛街/, district: "何文田" },
  { pattern: /天文台道|近天文台道/, district: "尖沙咀" },
  { pattern: /青敬路/, district: "青衣" },
  { pattern: /山東街/, district: "旺角" },
  { pattern: /荷李活道/, district: "上環" },
  { pattern: /禮頓道/, district: "銅鑼灣" },
];

/**
 * 德輔道西 house numbers run westward; do not map the whole street to one district.
 * ~224 → 西營盤; ~328–366 → 石塘咀; western high numbers → 堅尼地城.
 */
function isUnnumberedDesVoeuxRoadWest(address: string): boolean {
  return /德輔道西/.test(address) && !/德輔道西\s*\d{1,4}/.test(address);
}

const DES_VOEUX_COMPATIBLE_TITLE_DISTRICTS = new Set([
  "西營盤",
  "石塘咀",
  "堅尼地城",
  "上環",
]);

function titleDistrictContradictsUnnumberedDesVoeux(
  titleDistrict: string,
  address: string
): boolean {
  if (!isUnnumberedDesVoeuxRoadWest(address)) return false;
  return !DES_VOEUX_COMPATIBLE_TITLE_DISTRICTS.has(titleDistrict);
}

function inferDistrictFromUnnumberedDesVoeuxContext(
  address: string,
  description?: string | null
): string | undefined {
  if (!isUnnumberedDesVoeuxRoadWest(address)) return undefined;
  const desc = description?.trim() ?? "";
  if (/香港大學|西營盤/.test(desc)) return "西營盤";
  if (/堅尼地城/.test(desc)) return "堅尼地城";
  if (/石塘咀/.test(desc)) return "石塘咀";
  return undefined;
}

function districtFromDesVoeuxRoadWest(address: string): string | undefined {
  if (!/德輔道西/.test(address)) return undefined;
  const match = address.match(/德輔道西\s*(\d{1,4})/);
  if (!match) return undefined;
  const num = Number.parseInt(match[1], 10);
  if (Number.isNaN(num)) return undefined;
  if (num >= 400) return "堅尼地城";
  if (num >= 328) return "石塘咀";
  return "西營盤";
}

/**
 * 廣東道 spans TST, Jordan, Yau Ma Tei and Mong Kok — only hint when house number supports it.
 */
function districtFromCantonRoad(address: string): string | undefined {
  if (!/廣東道/.test(address)) return undefined;
  const match = address.match(/廣東道\s*(\d{1,4})/);
  if (!match) return undefined;
  const num = Number.parseInt(match[1], 10);
  if (Number.isNaN(num)) return undefined;
  if (num <= 299) return "尖沙咀";
  if (num >= 400 && num <= 680) return "油麻地";
  if (num >= 1100) return "太子";
  return undefined;
}

/** Belgravia Place and One Soho share 巴域街1號 — only One Soho / 朗豪坊 → 旺角. */
function districtFromBakeryStreetIfOneSoho(
  address: string,
  title: string,
  estate: string
): string | undefined {
  if (!/巴域街/.test(address)) return undefined;
  const combined = `${title}\n${estate}`;
  if (/One\s*Soho|朗豪坊/i.test(combined)) return "旺角";
  return undefined;
}

function isStreetNameMarketingTitle(text: string): boolean {
  const head = text.trim();
  if (!head) return false;
  if (/^太子道[东西南北]/.test(head)) return true;
  if (/^[\u4e00-\u9fa5]{2,10}道[东西南北]?(?:套|房)/.test(head)) return true;
  return false;
}

function districtFromAddressStreetHints(
  address: string,
  title = "",
  estate = ""
): string | undefined {
  const desVoeuxWest = districtFromDesVoeuxRoadWest(address);
  if (desVoeuxWest) return desVoeuxWest;
  const cantonRoad = districtFromCantonRoad(address);
  if (cantonRoad) return cantonRoad;
  const bakery = districtFromBakeryStreetIfOneSoho(address, title, estate);
  if (bakery) return bakery;
  for (const { pattern, district } of ADDRESS_STREET_DISTRICT_HINTS) {
    if (pattern.test(address)) return district;
  }
  return undefined;
}

/** Non-macro district from address text or known street→area hints (for title anchor). */
function findDistrictInAddressForAnchor(
  address: string,
  title = "",
  estate = ""
): string | undefined {
  const fromText = findDistrictInBoundedText(address, { misleadingStreetGuard: true });
  if (fromText && !MACRO_DISTRICT_LABELS.has(fromText)) return fromText;
  return districtFromAddressStreetHints(address, title, estate);
}

function districtFromHighwaySegmentMarker(text: string): string | undefined {
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`${esc}段`).test(text)) continue;
    const idx = text.indexOf(name);
    if (idx < 0) continue;
    if (isDistrictInMarketingContext(text, name, idx)) continue;
    return name;
  }
  return undefined;
}

function collectDistrictsInParentheses(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/[(（]([^)）]+)[)）]/g)) {
    const inner = match[1].trim();
    if (!inner) continue;
    const district = findDistrictInBoundedText(inner);
    if (district) found.push(district);
  }
  return found;
}

function preferSegmentDistrictInText(
  text: string,
  candidates: string[]
): string | undefined {
  const withSegment = candidates.filter((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`${esc}段`).test(text);
  });
  if (withSegment.length === 1) return withSegment[0];
  if (withSegment.length > 1) {
    return withSegment.sort((a, b) => b.length - a.length)[0];
  }
  return undefined;
}

/** Stock / audience phrases — leading district is not the property location. */
export function isStockOrAudienceMarketingTitle(title: string): boolean {
  return (
    /特平出租|睇即中|一次過睇|專才首選|優質.*租盤|太古地產灣仔租盤/.test(title) ||
    /灣仔.*特平|豪宅兩房單位|土瓜灣一次過/.test(title)
  );
}

function leadingDistrictInTitleHead(title: string): string | undefined {
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  if (!head) return undefined;
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (head.startsWith(name)) return name;
  }
  return undefined;
}

/** Template stock ad: leading district + 筍價/豪裝/房型, not a property location line. */
export function isTemplateStockMarketingTitle(title: string): boolean {
  if (isStockOrAudienceMarketingTitle(title)) return true;
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  const lead = leadingDistrictInTitleHead(title);
  if (!lead) return false;
  const rest = head.slice(lead.length).replace(/^[\s　，,、：:|｜]+/, "");
  if (!rest) return false;
  return (
    /^(筍價|豪裝筍價|豪裝|靚裝修|靚裝|特平|豪宅|唐樓)/.test(rest) ||
    (/^[一兩三四1-9]房/.test(rest) &&
      /實用|歡迎查詢|查詢|間隔|租|售/.test(rest))
  );
}

function titleDistrictMarketingBlocked(title: string): boolean {
  return (
    isTemplateStockMarketingTitle(title) ||
    isAgentMarketingTitle(title) ||
    isListingMarketingDistrictEstate(title) ||
    isStreetNameMarketingTitle(title)
  );
}

function propertyAnchorDistrict(
  input: {
    address?: string | null;
    metadata?: ListingMetadata;
    tags: string[];
    titleHead: string;
    titleFull: string;
    estateRaw: string;
  }
): string | undefined {
  const address = input.address?.trim() ?? "";
  const contextForNet = [input.titleHead, input.estateRaw, address].filter(Boolean).join(" ");
  if (address) {
    const fromAddr = findDistrictInAddressForAnchor(
      address,
      input.titleFull,
      input.estateRaw
    );
    if (fromAddr) return fromAddr;
  }
  return trySchoolNetDistrict(input.metadata, input.tags, contextForNet);
}

function districtKnownFromTitleHead(
  title: string,
  district: string
): boolean {
  if (isAgentMarketingTitle(title)) return false;
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  if (!head.includes(district)) return false;
  const pair = parseDistrictEstatePairFromTitleHead(title);
  if (pair.district === district) return true;
  const leadingEstate = extractLeadingEstateFromTitle(title);
  if (leadingEstate && head.startsWith(`${district} `)) return true;
  if (head.startsWith(district) && head.length <= district.length + 24) return true;
  return false;
}

function inferDistrictFromTitleListingBlurb(
  title: string,
  description: string | null | undefined,
  estateRaw: string
): string | undefined {
  const desc = description?.trim();
  if (!desc || descriptionLooksLikeAgentBoilerplate(desc)) return undefined;
  const leadingEstate =
    !isUnknownEstate(estateRaw) ? estateRaw : extractLeadingEstateFromTitle(title);
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`全${esc}同類`).test(title)) continue;
    if (leadingEstate && desc.includes(leadingEstate)) return name;
    const estateInDesc = desc.match(
      /([\u4e00-\u9fa5]{2,12}(?:苑|園|閣|中心|灣|臺|台|軒|邸|花園|山莊|豪園))/
    )?.[1];
    if (estateInDesc && desc.includes(estateInDesc)) return name;
  }
  return undefined;
}

function inferDistrictFromPropertyDescription(
  input: DistrictInferenceInput,
  titleHead: string,
  estateRaw: string,
  contextForNet: string
): string | undefined {
  const desc = input.description?.trim();
  if (!desc || descriptionLooksLikeAgentBoilerplate(desc)) return undefined;

  const trusted = collectTrustedDistrictMentions(desc, {
    misleadingStreetGuard: false,
    descriptionContext: true,
  });
  const unique = [...new Set(trusted)];
  if (unique.length !== 1) return undefined;

  const candidate = unique[0];
  if (
    conflictsWithSchoolNet(
      candidate,
      input.metadata ?? undefined,
      input.tags ?? [],
      contextForNet
    )
  ) {
    return undefined;
  }

  const estateForCheck =
    !isUnknownEstate(estateRaw) ? estateRaw : extractLeadingEstateFromTitle(input.title ?? "") ?? "";

  const firstChunk = desc.split(/[\n。；;]/)[0]?.slice(0, 120) ?? "";
  if (estateForCheck && desc.includes(estateForCheck)) return candidate;
  if (districtKnownFromTitleHead(input.title ?? "", candidate)) return candidate;
  if (
    firstChunk.includes(candidate) &&
    (estateForCheck ? firstChunk.includes(estateForCheck) : false)
  ) {
    return candidate;
  }
  const pair = parseDistrictEstatePairFromTitleHead(input.title ?? "");
  if (pair.district === candidate && pair.estate && desc.includes(pair.estate)) {
    return candidate;
  }
  const trimmedChunk = firstChunk.trim();
  if (
    trimmedChunk.startsWith(candidate) &&
    new RegExp(`^${candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s　，,]`).test(
      trimmedChunk
    )
  ) {
    return candidate;
  }
  const titleText = input.title ?? "";
  const esc = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (
    estateForCheck &&
    desc.includes(estateForCheck) &&
    new RegExp(`全${esc}同類`).test(titleText)
  ) {
    return candidate;
  }
  return undefined;
}

function isDistrictInAgentServiceAreaList(text: string, startIndex: number): boolean {
  const markers = ["主要代理區域", "代理區域", "服務區域", "服務地區", "專營區域"];
  for (const marker of markers) {
    let from = 0;
    while (from < text.length) {
      const idx = text.indexOf(marker, from);
      if (idx < 0 || idx >= startIndex) break;
      if (startIndex - idx <= 220) return true;
      from = idx + marker.length;
    }
  }
  return false;
}

/**
 * Leading district on title/estate is often a marketing label (套房、One Soho、北角(大厦)),
 * not the listing address.
 */
function isDistrictInListingMarketingLabel(
  text: string,
  district: string,
  startIndex: number
): boolean {
  if (startIndex !== 0) return false;
  const afterStart = startIndex + district.length;
  const after = text.slice(afterStart, afterStart + 24);
  if (/^套房/.test(after)) return true;
  if (/^洋樓/.test(after)) return true;
  if (/^開放式/.test(after)) return true;
  if (/^One\s*Soho/i.test(after)) return true;
  return false;
}

/** @deprecated alias */
function isDistrictInTitleRoomTypeLabel(
  text: string,
  district: string,
  startIndex: number
): boolean {
  return isDistrictInListingMarketingLabel(text, district, startIndex);
}

function isListingMarketingDistrictEstate(estate: string): boolean {
  const head = estate.trim();
  if (!head) return false;
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (!head.startsWith(name)) continue;
    if (isDistrictInListingMarketingLabel(head, name, 0)) return true;
  }
  return false;
}

function estateTextForDistrictInference(
  estateRaw: string | null | undefined,
  _title: string
): string {
  const e = estateRaw?.trim() ?? "";
  if (isUnknownEstate(e)) return "";
  if (isListingMarketingDistrictEstate(e)) return "";
  if (isStreetNameMarketingTitle(e)) return "";
  return e;
}

/** Bus-route chains, 校網 tags and agent branch lines in listing description. */
function isDistrictInDescriptionAgentContext(
  text: string,
  district: string,
  startIndex: number
): boolean {
  const before = text.slice(Math.max(0, startIndex - 28), startIndex);
  const afterStart = startIndex + district.length;
  const after = text.slice(afterStart, afterStart + 20);
  const localBefore = text.slice(Math.max(0, startIndex - 48), startIndex);
  if (/巴士路線|路線：|挪亞方舟/.test(before + text.slice(afterStart, afterStart + 40))) {
    return true;
  }
  if (isDistrictInAgentServiceAreaList(text, startIndex)) return true;
  if (/\d{2,4}[A-Z]?\s*$/.test(before)) return true;
  if (/[-－]\s*$/.test(before) && /[-－]/.test(after)) return true;
  if (/^站\s*[-－]/.test(after) || /^[-－]/.test(after)) return true;
  if (/^站(?:$|[ABCDE\d])/.test(after)) return true;
  if (/出口\s*$/.test(before) && /^站/.test(after)) return true;
  if (/^校網/.test(after)) return true;
  if (/校網\s*[（(]?[^）)]*$/.test(localBefore)) return true;
  if (/^樓市/.test(after) || /整體特色|市場優勢|市場走勢/.test(after)) return true;
  if (/主區/.test(after)) return true;
  if (/分行|分行地址|分行位置/.test(text) && /分行/.test(before + district + after)) {
    return true;
  }
  if (/界限街|太子道|彌敦道|旺角道/.test(before) && /^站/.test(after)) return true;
  return false;
}

function indexOfDistrictToken(text: string, district: string): number {
  const pattern = new RegExp(
    `(?:^|[\\s,，|｜/／]|【|\\[)${district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[\\s,，|｜/／]|】|\\])`
  );
  const m = pattern.exec(text);
  if (m) return m.index + m[0].indexOf(district);
  if (containsDistrictToken(text, district)) {
    return text.indexOf(district);
  }
  return -1;
}

type MentionGuardOptions = {
  misleadingStreetGuard?: boolean;
  /** Description/agent copy — reject bus routes, 校網 phrases, etc. */
  descriptionContext?: boolean;
  /** Title head — reject 銅鑼灣套房-style product labels. */
  titleRoomTypeGuard?: boolean;
};

function collectTrustedDistrictMentions(
  text: string,
  options?: MentionGuardOptions
): string[] {
  if (!text.trim()) return [];
  const streetGuard = options?.misleadingStreetGuard !== false;
  const descriptionContext = options?.descriptionContext === true;
  const titleRoomTypeGuard = options?.titleRoomTypeGuard === true;
  const found = new Map<string, number>();
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (!text.includes(name)) continue;
    let idx = indexOfDistrictToken(text, name);
    if (idx < 0 && text.startsWith(name)) idx = 0;
    if (idx < 0) continue;
    if (streetGuard && isDistrictEmbeddedInStreetName(text, name, idx)) continue;
    if (titleRoomTypeGuard && isDistrictInTitleRoomTypeLabel(text, name, idx)) continue;
    if (isDistrictInMarketingContext(text, name, idx)) continue;
    if (descriptionContext && isDistrictInDescriptionAgentContext(text, name, idx)) {
      continue;
    }
    if (!found.has(name)) found.set(name, idx);
  }
  for (const match of text.matchAll(/[【\[（(]([^】\]）)]+)[】\]）)]/g)) {
    const inner = match[1];
    const base = match.index ?? 0;
    const beforeParen = text.slice(Math.max(0, base - 24), base);
    if (descriptionContext && /校網\s*$/.test(beforeParen)) continue;
    for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
      if (!inner.includes(name)) continue;
      const rel = inner.indexOf(name);
      const idx = base + rel + 1;
      if (streetGuard && isDistrictEmbeddedInStreetName(text, name, idx)) continue;
      if (titleRoomTypeGuard && isDistrictInTitleRoomTypeLabel(text, name, idx)) continue;
      if (isDistrictInMarketingContext(text, name, idx)) continue;
      if (descriptionContext && isDistrictInDescriptionAgentContext(text, name, idx)) {
        continue;
      }
      if (!found.has(name)) found.set(name, idx);
    }
  }
  return [...found.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([name]) => name);
}

export function findDistrictInBoundedText(
  text: string,
  options?: MentionGuardOptions
): string | undefined {
  if (!text) return undefined;
  const streetGuard = options?.misleadingStreetGuard !== false;
  const fromHighwaySegment = districtFromHighwaySegmentMarker(text);
  if (fromHighwaySegment) return fromHighwaySegment;
  const parenDistricts = collectDistrictsInParentheses(text);
  if (parenDistricts.length === 1) return parenDistricts[0];
  const trusted = collectTrustedDistrictMentions(text, {
    misleadingStreetGuard: streetGuard,
    titleRoomTypeGuard: options?.titleRoomTypeGuard === true,
  });
  const fromSegment = preferSegmentDistrictInText(text, trusted);
  if (fromSegment) return fromSegment;
  if (trusted.length === 1) return trusted[0];
  if (trusted.length > 1) {
    const narrowed = preferSegmentDistrictInText(text, trusted);
    if (narrowed) return narrowed;
  }
  const titleRoomTypeGuard = options?.titleRoomTypeGuard === true;
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (containsDistrictToken(text, name)) {
      let idx = indexOfDistrictToken(text, name);
      if (idx < 0 && text.startsWith(name)) idx = 0;
      if (idx < 0) continue;
      if (streetGuard && isDistrictEmbeddedInStreetName(text, name, idx)) continue;
      if (titleRoomTypeGuard && isDistrictInTitleRoomTypeLabel(text, name, idx)) continue;
      if (idx >= 0 && !isDistrictInMarketingContext(text, name, idx)) return name;
    }
  }
  const lower = text.toLowerCase();
  for (const [alias, district] of Object.entries(ENGLISH_DISTRICT_ALIASES)) {
    if (lower.includes(alias)) return district;
  }
  return undefined;
}

function isUsableEstateForHint(
  estate: string,
  ambiguousEstates?: ReadonlySet<string>
): boolean {
  if (GENERIC_ESTATE_LABELS.has(estate)) return false;
  if (ambiguousEstates?.has(estate)) return false;
  return true;
}

export function districtFromSchoolNetLabel(
  label: string,
  contextText: string
): string | undefined {
  const num = schoolNetNumber(label);
  if (!num) return undefined;
  const candidates = SCHOOL_NET_CANDIDATES[num];
  if (!candidates?.length) return undefined;
  const hits = matchDistrictCandidatesInText(candidates, contextText);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return hits.sort((a, b) => b.length - a.length)[0];
  return undefined;
}

function trySchoolNetDistrict(
  meta: ListingMetadata | undefined,
  tags: string[],
  contextForNet: string
): string | undefined {
  for (const net of meta?.schoolNets ?? []) {
    if (!net.label) continue;
    const fromNet = districtFromSchoolNetLabel(net.label, contextForNet);
    if (fromNet) return fromNet;
  }
  for (const tag of tags) {
    if (!/\d+校網/.test(tag)) continue;
    const fromTag = districtFromSchoolNetLabel(tag, contextForNet);
    if (fromTag) return fromTag;
  }
  const nets = contextForNet.match(H28_SCHOOL_NET_PATTERN) ?? [];
  for (const net of nets) {
    const fromNet = districtFromSchoolNetLabel(net, contextForNet);
    if (fromNet) return fromNet;
  }
  return undefined;
}

function schoolNetRegion(label: string): H28Region | undefined {
  const macro = schoolNetMacroArea(label);
  if (!macro) return undefined;
  const asDistrict = macro.replace(/區$/, "");
  if (DISTRICT_TO_REGION[asDistrict]) {
    return getRegionForDistrict(asDistrict);
  }
  if (macro.includes("港島")) return "香港島";
  if (macro.includes("九龍")) return "九龍";
  if (macro.includes("新界")) return "新界";
  if (macro.includes("離島")) return "離島";
  return undefined;
}

function conflictsWithSchoolNet(
  candidate: string,
  meta: ListingMetadata | undefined,
  tags: string[],
  contextForNet: string
): boolean {
  const fromNet = trySchoolNetDistrict(meta, tags, contextForNet);
  if (!fromNet) return false;
  if (fromNet !== candidate) return true;
  return false;
}

export function inferRegionFromMetadata(
  metadata: ListingMetadata | undefined
): H28Region | undefined {
  const raw = metadata?.region;
  if (raw === "港島") return "香港島";
  if (raw && ["香港島", "九龍", "新界", "離島"].includes(raw)) {
    return raw as H28Region;
  }
  return undefined;
}

export interface DistrictInferenceInput {
  district?: string | null;
  estate?: string | null;
  title?: string | null;
  description?: string | null;
  address?: string | null;
  metadata?: ListingMetadata | null;
  tags?: string[] | null;
  estateDistrictHints?: EstateDistrictHints;
  ambiguousEstates?: ReadonlySet<string>;
}

export interface DistrictInferenceResult {
  district?: string;
  estate?: string;
  region?: H28Region;
  regionOnly?: boolean;
  source?: string;
}

/** Agent slogans — leading district tokens are not location claims. */
export function isAgentMarketingTitle(title: string): boolean {
  return /租盤專家|放盤專家|盤專家|銷售專員|租務專員|資深專員|精英專隊|地產專家|租賃專員/.test(
    title
  );
}

function extractLeadingEstateFromTitle(title: string): string | undefined {
  if (isAgentMarketingTitle(title)) return undefined;
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  if (!head) return undefined;
  const match = head.match(LEADING_ESTATE_TITLE);
  if (!match?.[1]) return undefined;
  const name = normalizeEstate(match[1]);
  if (GENERIC_ESTATE_LABELS.has(name) || name.length < 2) return undefined;
  if (DISTRICT_TO_REGION[name] && !MACRO_DISTRICT_LABELS.has(name)) {
    return undefined;
  }
  return name;
}

/** First two title tokens when the first is a known sub-district. */
function parseDistrictEstatePairFromTitleHead(title: string): {
  district?: string;
  estate?: string;
} {
  if (isAgentMarketingTitle(title)) return {};
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  const tokens = head.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return {};
  const districtToken = tokens[0].replace(/^[【\[]/, "");
  const estateToken = tokens[1].replace(/[】\]]/g, "");
  if (
    !DISTRICT_TO_REGION[districtToken] ||
    MACRO_DISTRICT_LABELS.has(districtToken)
  ) {
    return {};
  }
  if (estateToken.length < 2 || /^\d/.test(estateToken)) return {};
  const estate = normalizeEstate(estateToken);
  if (GENERIC_ESTATE_LABELS.has(estate)) return {};
  if (DISTRICT_TO_REGION[estate] && !MACRO_DISTRICT_LABELS.has(estate)) {
    return {};
  }
  return { district: districtToken, estate };
}

function collectFieldDistrictMentions(
  text: string,
  opts?: MentionGuardOptions
): string[] {
  if (!text.trim()) return [];
  return collectTrustedDistrictMentions(text, opts);
}

function inferSingleDistrictFromCombinedText(
  input: {
    title: string;
    estate?: string | null;
    address?: string | null;
    description?: string | null;
    metadata?: ListingMetadata;
    tags: string[];
  },
  contextForNet: string
): string | undefined {
  if (titleDistrictMarketingBlocked(input.title)) return undefined;
  const titleHead = splitTitleSegments(input.title)[0]?.trim() ?? "";
  const estate = estateTextForDistrictInference(input.estate, input.title);
  const address = input.address?.trim() ?? "";
  const desc =
    input.description && !descriptionLooksLikeAgentBoilerplate(input.description)
      ? input.description.trim()
      : "";

  const titleM = collectFieldDistrictMentions(titleHead, {
    misleadingStreetGuard: true,
    descriptionContext: false,
    titleRoomTypeGuard: true,
  });
  const estateM = collectFieldDistrictMentions(estate, {
    misleadingStreetGuard: true,
    descriptionContext: false,
    titleRoomTypeGuard: true,
  });
  const addressM = collectFieldDistrictMentions(address, {
    misleadingStreetGuard: true,
    descriptionContext: false,
  });
  const descM = desc
    ? collectFieldDistrictMentions(desc, {
        misleadingStreetGuard: false,
        descriptionContext: true,
      })
    : [];

  const propertyMentions = [...titleM, ...estateM, ...addressM];
  const propertyUnique = [...new Set(propertyMentions)];
  const descUnique = [...new Set(descM)];

  let candidate: string | undefined;
  if (propertyUnique.length === 1 && descUnique.length === 0) {
    candidate = propertyUnique[0];
  } else if (propertyUnique.length === 0 && descUnique.length === 1) {
    candidate = descUnique[0];
  } else if (
    propertyUnique.length === 1 &&
    descUnique.length === 1 &&
    propertyUnique[0] === descUnique[0]
  ) {
    candidate = propertyUnique[0];
  } else {
    return undefined;
  }

  if (
    conflictsWithSchoolNet(
      candidate,
      input.metadata,
      input.tags,
      contextForNet
    )
  ) {
    return undefined;
  }
  if (
    candidate &&
    titleDistrictContradictsUnnumberedDesVoeux(candidate, address)
  ) {
    return undefined;
  }
  const anchor = address
    ? findDistrictInAddressForAnchor(
        address,
        input.title ?? "",
        input.estate ?? ""
      )
    : undefined;
  if (anchor && candidate !== anchor) {
    return undefined;
  }
  return candidate;
}

function titleHeadDistrict(title: string): string | undefined {
  if (isAgentMarketingTitle(title)) return undefined;
  const head = splitTitleSegments(title)[0]?.trim() ?? "";
  if (!head) return undefined;
  const trusted = collectTrustedDistrictMentions(head, {
    misleadingStreetGuard: true,
    titleRoomTypeGuard: true,
  });
  if (trusted.length === 1) return trusted[0];
  const first = head.split(/\s+/)[0]?.trim();
  if (first && DISTRICT_TO_REGION[first] && !MACRO_DISTRICT_LABELS.has(first)) {
    const idx = head.indexOf(first);
    if (
      !isDistrictInTitleRoomTypeLabel(head, first, idx) &&
      !isDistrictInMarketingContext(head, first, idx)
    ) {
      return first;
    }
  }
  return findDistrictInBoundedText(head, { titleRoomTypeGuard: true });
}

function applyMacroDistrictGuard(result: DistrictInferenceResult): void {
  if (!result.district) return;
  const d = normalizeDistrict(result.district);
  if (MACRO_DISTRICT_LABELS.has(d)) {
    const region = macroLabelToRegion(d);
    if (region) result.region = region;
    result.regionOnly = true;
    delete result.district;
    return;
  }
  result.district = d;
  result.regionOnly = false;
}

export function inferDistrictAndEstate(
  input: DistrictInferenceInput
): DistrictInferenceResult {
  const result: DistrictInferenceResult = {};
  const meta = input.metadata ?? undefined;
  const tags = input.tags ?? [];
  const title = input.title?.trim() ?? "";
  const address = input.address?.trim() ?? "";
  const estateRaw = input.estate?.trim() ?? "";

  const titleHead = title ? splitTitleSegments(title)[0]?.trim() ?? "" : "";
  const titleMentions =
    titleHead && !titleDistrictMarketingBlocked(title)
      ? collectTrustedDistrictMentions(titleHead, {
          misleadingStreetGuard: true,
          titleRoomTypeGuard: true,
        })
      : [];
  const contextForNet = [titleHead, estateRaw, address].filter(Boolean).join(" ");
  const netConflictContext = [contextForNet, descriptionSchoolNetSnippet(input.description)]
    .filter(Boolean)
    .join(" ");
  const anchorDistrict = propertyAnchorDistrict({
    address,
    metadata: meta,
    tags,
    titleHead,
    titleFull: title,
    estateRaw,
  });

  if (isUnknownDistrict(input.district)) {
    if (
      !isUnknownEstate(estateRaw) &&
      isUsableEstateForHint(estateRaw, input.ambiguousEstates) &&
      input.estateDistrictHints?.has(estateRaw)
    ) {
      result.district = input.estateDistrictHints.get(estateRaw);
      result.source = "estateHistogram";
    }

    if (!result.district && address) {
      const fromAddr = findDistrictInBoundedText(address, {
        misleadingStreetGuard: true,
      });

      if (fromAddr && MACRO_DISTRICT_LABELS.has(fromAddr)) {
        const region = macroLabelToRegion(fromAddr);
        if (region) {
          result.region = region;
          result.regionOnly = true;
          result.source = "addressMacro";
        }
      } else if (fromAddr) {
        const netConflict = conflictsWithSchoolNet(
          fromAddr,
          meta,
          tags,
          netConflictContext
        );
        if (!netConflict) {
          result.district = fromAddr;
          result.source = "address";
        }
      }
    }

    if (!result.district) {
      const fromNet = trySchoolNetDistrict(meta, tags, contextForNet);
      if (fromNet) {
        result.district = fromNet;
        result.source = "schoolNet";
      }
    }

    if (!result.district && !titleDistrictMarketingBlocked(title)) {
      if (
        titleMentions.length === 1 &&
        !titleDistrictContradictsUnnumberedDesVoeux(titleMentions[0], address) &&
        !conflictsWithSchoolNet(titleMentions[0], meta, tags, netConflictContext) &&
        (!anchorDistrict || titleMentions[0] === anchorDistrict)
      ) {
        result.district = titleMentions[0];
        result.source = "titleMention";
      }

      if (!result.district && titleHead) {
        const fromTitle = titleHeadDistrict(title);
        if (
          fromTitle &&
          !MACRO_DISTRICT_LABELS.has(fromTitle) &&
          !titleDistrictContradictsUnnumberedDesVoeux(fromTitle, address) &&
          !conflictsWithSchoolNet(fromTitle, meta, tags, netConflictContext) &&
          (!anchorDistrict || fromTitle === anchorDistrict)
        ) {
          result.district = fromTitle;
          result.source = "title";
        }
      }
    }

    if (!result.district) {
      const nets = [
        ...(meta?.schoolNets?.map((n) => n.label).filter(Boolean) ?? []),
        ...tags.filter((t) => /\d+校網/.test(t)),
      ];
      for (const label of nets) {
        if (!label) continue;
        const region = schoolNetRegion(label);
        if (region) {
          result.region = region;
          result.regionOnly = true;
          result.source = "schoolNetRegionOnly";
          break;
        }
      }
    }
  }

  if (
    isUnknownDistrict(input.district) &&
    !result.district &&
    title &&
    !descriptionLooksLikeAgentBoilerplate(input.description)
  ) {
    const fromCombined = inferSingleDistrictFromCombinedText(
      {
        title,
        estate: estateRaw,
        address: input.address,
        description: input.description,
        metadata: meta,
        tags,
      },
      contextForNet
    );
    if (fromCombined) {
      result.district = fromCombined;
      result.source = "singleDistrictMention";
    }
  }

  if (isUnknownDistrict(input.district) && !result.district && input.description) {
    const fromBlurb = inferDistrictFromTitleListingBlurb(
      title,
      input.description,
      estateRaw
    );
    if (
      fromBlurb &&
      (!anchorDistrict || fromBlurb === anchorDistrict)
    ) {
      result.district = fromBlurb;
      result.source = "propertyDescription";
    }
    const fromDesc =
      result.district == null
        ? inferDistrictFromPropertyDescription(
            input,
            titleHead,
            estateRaw,
            contextForNet
          )
        : undefined;
    if (
      fromDesc &&
      (!anchorDistrict || fromDesc === anchorDistrict)
    ) {
      result.district = fromDesc;
      result.source = "propertyDescription";
    }
  }

  if (
    isUnknownDistrict(input.district) &&
    isUnknownEstate(input.estate) &&
    title
  ) {
    const pair = parseDistrictEstatePairFromTitleHead(title);
    if (
      pair.district &&
      !result.district &&
      !titleDistrictMarketingBlocked(title) &&
      (!anchorDistrict || pair.district === anchorDistrict)
    ) {
      result.district = pair.district;
      result.source = "titleDistrictEstatePair";
    }
    if (pair.estate) {
      result.estate = normalizeEstate(pair.estate);
      result.source = result.source ?? "titleDistrictEstatePair";
    }
  }

  if (isUnknownEstate(input.estate) && title) {
    const leadingEstate = extractLeadingEstateFromTitle(title);
    if (leadingEstate) {
      result.estate = leadingEstate;
      result.source = result.source ?? "titleLeadingEstate";
      const segments = title.split("|")[0]?.trim().split(/\s+/) ?? [];
      if (
        segments.length >= 2 &&
        isUnknownDistrict(input.district) &&
        !result.district
      ) {
        const maybeDistrict = segments[0];
        if (
          DISTRICT_TO_REGION[maybeDistrict] &&
          !MACRO_DISTRICT_LABELS.has(maybeDistrict) &&
          maybeDistrict !== leadingEstate &&
          (!anchorDistrict || maybeDistrict === anchorDistrict) &&
          !titleDistrictMarketingBlocked(title)
        ) {
          result.district = maybeDistrict;
          result.source = "titleDistrictEstate";
        }
      }
    }

    const pipeParts = splitTitleSegments(title);
    if (pipeParts.length >= 2) {
      const left = pipeParts[0];
      const segments = left.split(/\s+/).filter(Boolean);
      if (segments.length >= 2) {
        const maybeDistrict = segments[0];
        const maybeEstate = segments.slice(1).join(" ");
        if (
          DISTRICT_TO_REGION[maybeDistrict] &&
          !MACRO_DISTRICT_LABELS.has(maybeDistrict) &&
          maybeEstate.length >= 2 &&
          !GENERIC_ESTATE_LABELS.has(maybeEstate)
        ) {
          if (
            !result.district &&
            isUnknownDistrict(input.district) &&
            (!anchorDistrict || maybeDistrict === anchorDistrict) &&
            !titleDistrictMarketingBlocked(title)
          ) {
            result.district = maybeDistrict;
          }
          result.estate = normalizeEstate(maybeEstate);
          result.source = result.source ?? "titlePipe";
        }
      }
    }
  }

  if (
    result.district &&
    anchorDistrict &&
    result.district !== anchorDistrict &&
    result.source &&
    !["address", "schoolNet", "estateHistogram"].includes(result.source)
  ) {
    delete result.district;
    result.source = undefined;
  }

  if (!result.district && anchorDistrict) {
    result.district = anchorDistrict;
    result.source = "propertyAnchor";
  }

  if (isUnknownDistrict(input.district) && !result.district && address) {
    const fromDesVoeuxCtx = inferDistrictFromUnnumberedDesVoeuxContext(
      address,
      input.description
    );
    if (fromDesVoeuxCtx) {
      result.district = fromDesVoeuxCtx;
      result.source = "propertyAnchor";
    }
  }

  if (
    title &&
    isTemplateStockMarketingTitle(title) &&
    anchorDistrict &&
    result.district &&
    result.district !== anchorDistrict
  ) {
    result.district = anchorDistrict;
    result.source = "propertyAnchor";
  }

  applyMacroDistrictGuard(result);

  const districtForRegion = result.district ?? input.district ?? undefined;
  if (districtForRegion && !isUnknownDistrict(districtForRegion)) {
    result.region = getRegionForDistrict(districtForRegion);
  } else if (!result.region) {
    const fromMeta = inferRegionFromMetadata(meta);
    if (fromMeta) result.region = fromMeta;
  }

  return result;
}

export function applyDistrictInference<T extends DistrictInferenceInput>(
  listing: T
): T & { district: string; estate: string; metadata?: ListingMetadata } {
  const inferred = inferDistrictAndEstate(listing);
  const meta = { ...(listing.metadata ?? {}) } as ListingMetadata;
  const wasUnknown = isUnknownDistrict(listing.district);

  const district = wasUnknown
    ? inferred.district ?? listing.district ?? UNKNOWN_DISTRICT
    : listing.district!.trim();

  const estate = isUnknownEstate(listing.estate)
    ? inferred.estate ?? listing.estate ?? UNKNOWN_ESTATE
    : listing.estate!.trim();

  if (wasUnknown && inferred.district && !inferred.regionOnly) {
    meta.districtInferred = true;
  }

  if (inferred.region && !meta.region) {
    meta.region = inferred.region;
  }

  return {
    ...listing,
    district: normalizeDistrict(district),
    estate: normalizeEstate(estate),
    metadata: meta,
  };
}

export function evaluateDistrictInferenceAccuracy(
  rows: (DistrictInferenceInput & { district: string })[],
  index?: EstateDistrictIndex
): {
  evaluated: number;
  correct: number;
  blank: number;
  wrong: number;
  accuracy: number;
  samples: { expected: string; inferred?: string; title?: string | null }[];
} {
  let correct = 0;
  let blank = 0;
  let wrong = 0;
  const samples: { expected: string; inferred?: string; title?: string | null }[] = [];

  for (const row of rows) {
    if (isUnknownDistrict(row.district)) continue;
    const inferred = inferDistrictAndEstate({
      ...row,
      district: UNKNOWN_DISTRICT,
      estateDistrictHints: index?.uniqueHints,
      ambiguousEstates: index?.ambiguousEstates,
    });
    if (!inferred.district) {
      blank += 1;
      continue;
    }
    const ok = inferred.district === row.district;
    if (ok) correct += 1;
    else {
      wrong += 1;
      if (samples.length < 15) {
        samples.push({
          expected: row.district,
          inferred: inferred.district,
          title: row.title,
        });
      }
    }
  }

  const evaluated = correct + wrong + blank;
  return {
    evaluated,
    correct,
    blank,
    wrong,
    accuracy: correct + wrong > 0 ? correct / (correct + wrong) : 0,
    samples,
  };
}