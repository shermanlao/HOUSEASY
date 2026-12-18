import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";

/** Label before the licensed business name on 28Hse detail pages. */
export const H28_LICENSED_COMPANY_LABEL = "營業名稱（營業詳情說明書上所載）";

const LICENSED_NAME_RE = new RegExp(
  `${H28_LICENSED_COMPANY_LABEL}\\s*([\\u4e00-\\u9fff][\\u4e00-\\u9fffA-Za-z（）()·\\s]{1,56}?有限公司)`
);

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
  text = text.split(H28_LICENSED_COMPANY_LABEL).join(" ").replace(/\s+/g, " ").trim();

  const candidates = text.match(COMPANY_CANDIDATE_RE) ?? [];
  if (candidates.length) {
    return pickBestCompanyName(candidates);
  }

  const beforeCss = text.split(/[.{]/)[0]?.trim();
  if (beforeCss && beforeCss.length >= 4) {
    return fixTruncatedCompanyLimited(beforeCss);
  }

  const trimmed = text.trim();
  return trimmed.length >= 2 ? fixTruncatedCompanyLimited(trimmed) : undefined;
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
  const licensed = bodyText.match(LICENSED_NAME_RE)?.[1];
  if (licensed) {
    return sanitizeAgentCompanyName(licensed);
  }

  const fromLink = $("a.company_fullname_btn").first().text().replace(/\s+/g, " ").trim();
  if (fromLink) {
    const cleaned = sanitizeAgentCompanyName(fromLink);
    if (cleaned) return cleaned;
  }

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