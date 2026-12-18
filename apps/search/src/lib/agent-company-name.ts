import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";

/** Label before the licensed business name on 28Hse detail pages (long form). */
export const H28_LICENSED_COMPANY_LABEL = "營業名稱（營業詳情說明書上所載）";

/** Variant without 「上」 — seen in older stored metadata (~21 rows). */
export const H28_LICENSED_COMPANY_LABEL_SHORT = "營業名稱（營業詳情說明書所載）";

const H28_LICENSED_LABELS = [
  H28_LICENSED_COMPANY_LABEL,
  H28_LICENSED_COMPANY_LABEL_SHORT,
] as const;

const LICENSED_WITH_LIMITED_RE =
  /營業名稱（營業詳情說明書(?:上)?所載）\s*([\u4e00-\u9fff][\u4e00-\u9fffA-Za-z（）()·]{0,48}有限公司)/;

const LICENSED_ANY_RE =
  /營業名稱（營業詳情說明書(?:上)?所載）\s*([\u4e00-\u9fffA-Za-z（）()·]{2,40})/;

const COMPANY_CANDIDATE_RE =
  /[\u4e00-\u9fff][\u4e00-\u9fffA-Za-z（）()·]{0,48}有限公司/g;

/** Remove inline stylesheet fragments accidentally included in scraped text nodes. */
function stripEmbeddedCss(text: string): string {
  return text
    .replace(/\s*\.[^{]+\{[^}]*\}/g, " ")
    .replace(/::[a-z-]+/gi, " ")
    .replace(/\bcontent\s*:\s*[^;]+;?/gi, " ")
    .replace(/!important/gi, " ");
}

function stripLicensedLabels(text: string): string {
  let t = text;
  for (const label of H28_LICENSED_LABELS) {
    t = t.split(label).join(" ");
  }
  return t.replace(/\s+/g, " ").trim();
}

function fixTruncatedCompanyLimited(name: string): string {
  return name
    .replace(/地產代理限公司/g, "地產代理有限公司")
    .replace(/物業代理限公司/g, "物業代理有限公司");
}

function scoreCompanyCandidate(name: string): number {
  const compact = name.replace(/\s+/g, "");
  let score = compact.length;
  if (compact.includes("代理有限公司")) score += 20;
  else if (compact.endsWith("有限公司")) score += 10;
  if (compact.includes("代理限公司")) score -= 15;
  return score;
}

function pickBestCompanyName(candidates: string[]): string {
  const unique = [...new Set(candidates.map((c) => c.replace(/\s+/g, "").trim()))].filter(
    (c) => c.length >= 4
  );
  unique.sort((a, b) => scoreCompanyCandidate(b) - scoreCompanyCandidate(a));
  return fixTruncatedCompanyLimited(unique[0] ?? candidates[0]);
}

/** Licensed name immediately after a 28Hse label in scraped text (may omit 「有限公司」). */
function licensedNameFromRaw(raw: string): string | undefined {
  const withLimited = raw.match(LICENSED_WITH_LIMITED_RE)?.[1]?.trim();
  if (withLimited) return fixTruncatedCompanyLimited(withLimited.replace(/\s+/g, ""));

  const any = raw.match(LICENSED_ANY_RE)?.[1]?.trim();
  if (!any) return undefined;
  const compact = any.split(/[.{]/)[0]?.replace(/\s+/g, "").trim();
  return compact && compact.length >= 2 ? compact : undefined;
}

/** Lead fragment before CSS / labels (usually the company link text). */
function leadCompanyFragment(raw: string): string | undefined {
  let beforeLabel = raw;
  for (const label of H28_LICENSED_LABELS) {
    const idx = beforeLabel.indexOf(label);
    if (idx >= 0) {
      beforeLabel = beforeLabel.slice(0, idx);
      break;
    }
  }
  const text = stripEmbeddedCss(beforeLabel);
  const lead = text.split(/[.{>]/)[0]?.replace(/\s+/g, " ").trim();
  if (!lead || lead.length < 2) return undefined;
  if (H28_LICENSED_LABELS.some((l) => lead.includes(l))) return undefined;
  return lead;
}

/**
 * When link text and licensed name differ (e.g. 香港置業(地產代理) + 香港置業), show one string.
 */
function resolveLeadAndLicensed(lead?: string, licensed?: string): string | undefined {
  const parts = [lead, licensed]
    .map((p) => p?.replace(/\s+/g, "").trim())
    .filter((p): p is string => !!p && p.length >= 2);

  if (!parts.length) return undefined;
  if (parts.length === 1) return fixTruncatedCompanyLimited(parts[0]);

  const unique = [...new Set(parts)];
  if (unique.length === 1) return fixTruncatedCompanyLimited(unique[0]);

  unique.sort((a, b) => b.length - a.length);
  const longest = unique[0];
  const shorter = unique[1];

  if (longest.startsWith(shorter) || shorter.startsWith(longest)) {
    return fixTruncatedCompanyLimited(longest);
  }

  return fixTruncatedCompanyLimited(longest);
}

function dedupeNameFragments(text: string): string | undefined {
  const licensed = licensedNameFromRaw(text);
  const lead = leadCompanyFragment(text);

  const resolved = resolveLeadAndLicensed(lead, licensed);
  if (resolved) return resolved;

  const tail = stripLicensedLabels(stripEmbeddedCss(text));
  const fragments = tail
    .split(/\s+/)
    .map((f) => f.trim())
    .filter((f) => f.length >= 2 && !H28_LICENSED_LABELS.some((l) => f.includes(l)));

  if (!fragments.length) return undefined;

  const compact = [...new Set(fragments.map((f) => f.replace(/\s+/g, "")))];
  compact.sort((a, b) => b.length - a.length);
  if (compact.length >= 2) {
    const resolved = resolveLeadAndLicensed(compact[0], compact[1]);
    if (resolved) return resolved;
  }

  return fixTruncatedCompanyLimited(compact[0]);
}

/**
 * Normalize a stored or scraped agency company name for display (and sync).
 * Strips 28Hse CSS leakage, licence labels, and duplicate fragments.
 */
export function sanitizeAgentCompanyName(
  raw: string | undefined | null
): string | undefined {
  if (!raw?.trim()) return undefined;

  let text = raw.replace(/\s+/g, " ").trim();
  text = stripEmbeddedCss(text);
  text = stripLicensedLabels(text);

  const candidates = text.match(COMPANY_CANDIDATE_RE) ?? [];
  if (candidates.length) {
    return pickBestCompanyName(candidates);
  }

  return dedupeNameFragments(raw);
}

export function cheerioHeadingTextWithoutStyle($el: Cheerio<Element>): string {
  const clone = $el.clone();
  clone.find("style,script").remove();
  return clone.text().replace(/\s+/g, " ").trim();
}

function looksLikeAgentPersonHeading(text: string): boolean {
  return /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(text);
}

/** Extract agency company name from a 28Hse property detail page. */
export function extractH28CompanyName($: CheerioAPI, bodyText: string): string | undefined {
  const licensedLimited = bodyText.match(LICENSED_WITH_LIMITED_RE)?.[1];
  if (licensedLimited) {
    return sanitizeAgentCompanyName(licensedLimited);
  }

  const licensedAny = licensedNameFromRaw(bodyText);
  const fromLink = $("a.company_fullname_btn").first().text().replace(/\s+/g, " ").trim();

  const merged = resolveLeadAndLicensed(fromLink || undefined, licensedAny);
  if (merged) return sanitizeAgentCompanyName(merged);

  const companyH4 = $("h4")
    .filter((_, el) => {
      const t = cheerioHeadingTextWithoutStyle($(el));
      if (!t || looksLikeAgentPersonHeading(t)) return false;
      return t.includes("有限公司") || t.includes("地產") || t.includes("物業");
    })
    .first();

  if (companyH4.length) {
    return sanitizeAgentCompanyName(cheerioHeadingTextWithoutStyle(companyH4));
  }

  return undefined;
}