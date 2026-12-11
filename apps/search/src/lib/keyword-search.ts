import type { Prisma } from "@prisma/client";
import { findDistrictInText } from "@/lib/district-inference";

const SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  层: "層",
  东: "東",
  南: "南",
  西: "西",
  北: "北",
  网: "網",
  销: "銷",
  险: "險",
  阔: "闊",
  厅: "廳",
  滨: "濱",
  湾: "灣",
  硕: "碩",
  楼: "樓",
  价: "價",
  户: "戶",
  岛: "島",
  线: "線",
  广: "廣",
  长: "長",
  门: "門",
  电: "電",
  车: "車",
  园: "園",
  汉: "漢",
  丰: "豐",
  众: "眾",
  华: "華",
};

/** Escape user input for SQLite LIKE (Prisma `contains`). */
export function escapeLikePattern(raw: string): string {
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

function tokenMatchClause(token: string): Prisma.PropertyListingWhereInput {
  const pattern = escapeLikePattern(token);
  const districtHint = findDistrictInText(token);
  const clauses: Prisma.PropertyListingWhereInput[] = [
    { title: { contains: pattern } },
    { estate: { contains: pattern } },
    { description: { contains: pattern } },
    { district: { contains: pattern } },
    { address: { contains: pattern } },
    { metadata: { contains: pattern } },
  ];
  if (districtHint && districtHint !== token) {
    clauses.push({ district: districtHint });
  }
  return { OR: clauses };
}

/** All tokens must match at least one field (AND of per-token OR clauses). */
export function buildKeywordSearchWhere(
  q: string | undefined
): Prisma.PropertyListingWhereInput | null {
  const tokens = tokenizeSearchQuery(q ?? "");
  if (!tokens.length) return null;

  const andClauses = tokens.map(tokenMatchClause);
  return andClauses.length === 1 ? andClauses[0] : { AND: andClauses };
}