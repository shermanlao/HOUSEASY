/**
 * School nets cover multiple sub-districts — never map the parenthetical area alone to one label.
 * Candidate lists aligned to Hong Kong primary school nets (EDB).
 */
export const SCHOOL_NET_CANDIDATES: Record<string, readonly string[]> = {
  "40": ["深水埗", "長沙灣", "荔枝角", "美孚"],
  "41": ["九龍塘", "何文田", "石硤尾", "樂富", "黃大仙"],
  "43": ["何文田", "紅磡", "土瓜灣", "九龍城", "啟德"],
  "45": ["觀塘", "牛頭角", "九龍灣", "藍田", "油塘"],
  "64": ["荃灣", "葵涌", "葵芳", "青衣", "大窩口", "深井"],
  "72": ["元朗", "天水圍", "洪水橋"],
  "74": ["元朗", "天水圍", "洪水橋"],
  "80": ["上水", "粉嶺", "沙頭角"],
  "88": ["沙田", "大圍", "火炭", "馬鞍山"],
  "89": ["沙田", "大圍", "馬鞍山", "火炭"],
  "91": ["沙田", "大圍", "火炭"],
  "95": ["西貢", "將軍澳", "坑口", "寶琳", "康城", "調景嶺"],
  "97": ["沙田", "大圍", "馬鞍山"],
  "98": ["東涌", "愉景灣", "馬灣", "長洲"],
};

export function schoolNetNumber(label: string): string | undefined {
  return label.match(/(\d{2})校網/)?.[1];
}

export function schoolNetMacroArea(label: string): string | undefined {
  const match = label.match(/\d+校網\(([^)]+)\)/);
  return match?.[1]?.replace(/區$/, "");
}

export function matchDistrictCandidatesInText(
  candidates: readonly string[],
  text: string
): string[] {
  const hits: string[] = [];
  const ordered = [...candidates].sort((a, b) => b.length - a.length);
  for (const name of ordered) {
    if (containsDistrictToken(text, name)) hits.push(name);
  }
  return hits;
}

/** Avoid matching 中環 inside 近機場中環 — require token boundaries in HK text. */
export function containsDistrictToken(text: string, district: string): boolean {
  if (!text || !district) return false;
  const pattern = new RegExp(
    `(?:^|[\\s,，|｜/／])${escapeRegExp(district)}(?:$|[\\s,，|｜/／])`
  );
  if (pattern.test(text)) return true;
  const bracketPattern = new RegExp(
    `(?:【|\\[)${escapeRegExp(district)}(?:】|\\])`
  );
  if (bracketPattern.test(text)) return true;
  if (text.startsWith(district)) {
    const rest = text.slice(district.length);
    if (rest === "") return true;
    if (/^[\s,，|｜/／]/.test(rest)) return true;
    // 洪水橋洪順路18號 — district name directly before road / estate name.
    if (/^[\u4e00-\u9fa5]/.test(rest)) return true;
    return false;
  }
  return false;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}