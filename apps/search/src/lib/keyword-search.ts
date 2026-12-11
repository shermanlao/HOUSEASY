import { prisma } from "@/lib/db";
import { findDistrictInBoundedText } from "@/lib/district-inference";

const SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  层: "層",
  东: "東",
  网: "網",
  楼: "樓",
  价: "價",
  湾: "灣",
};

export function sqliteLikeEscape(raw: string): string {
  return raw.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function normalizeSearchToken(token: string): string {
  let t = token.trim();
  if (!t) return "";
  for (const [simp, trad] of Object.entries(SIMPLIFIED_TO_TRADITIONAL)) {
    t = t.split(simp).join(trad);
  }
  return t;
}

export function tokenizeSearchQuery(q: string): string[] {
  const normalized = q.trim().replace(/\s+/g, " ");
  if (!normalized) return [];
  return normalized
    .split(" ")
    .map(normalizeSearchToken)
    .filter(Boolean);
}

const KEYWORD_FIELD_COUNT = 6;

/**
 * SQLite LIKE with ESCAPE (Prisma `contains` treats %/_ as wildcards with no escape).
 */
export async function listingIdsForKeywordQuery(
  q: string | undefined
): Promise<string[] | null> {
  const tokens = tokenizeSearchQuery(q ?? "");
  if (!tokens.length) return null;

  const tokenClauses: string[] = [];
  const params: string[] = [];

  for (const token of tokens) {
    const pattern = `%${sqliteLikeEscape(token)}%`;
    tokenClauses.push(
      `(title LIKE ? ESCAPE '\\'
        OR estate LIKE ? ESCAPE '\\'
        OR description LIKE ? ESCAPE '\\'
        OR district LIKE ? ESCAPE '\\'
        OR address LIKE ? ESCAPE '\\'
        OR metadata LIKE ? ESCAPE '\\')`
    );
    for (let i = 0; i < KEYWORD_FIELD_COUNT; i++) {
      params.push(pattern);
    }

    const districtHint = findDistrictInBoundedText(token);
    if (districtHint && districtHint !== token) {
      tokenClauses.push(`district = ?`);
      params.push(districtHint);
    }
  }

  const sql = `SELECT id FROM property_listings WHERE ${tokenClauses.join(" AND ")}`;
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(sql, ...params);
  return rows.map((row) => row.id);
}