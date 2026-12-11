/**
 * School nets cover multiple sub-districts — never map the parenthetical area alone to one label.
 * Candidates are narrowed using title / address / estate text.
 */
export const SCHOOL_NET_CANDIDATES: Record<string, readonly string[]> = {
  "40": ["深水埗", "長沙灣", "荔枝角", "美孚"],
  "41": ["九龍塘", "何文田", "石硤尾", "樂富", "黃大仙"],
  "43": ["何文田", "紅磡", "土瓜灣", "九龍城", "啟德"],
  "45": ["觀塘", "牛頭角", "九龍灣", "藍田", "油塘"],
  "64": ["鰂魚涌", "太古", "西灣河", "筲箕灣", "柴灣"],
  "72": ["元朗", "天水圍", "洪水橋"],
  "74": ["元朗", "天水圍", "洪水橋"],
  "80": ["荃灣", "葵涌", "葵芳", "大窩口"],
  "88": ["青衣", "葵涌", "深井"],
  "89": ["沙田", "大圍", "馬鞍山", "火炭"],
  "91": ["大埔", "太和", "白石角"],
  "95": ["西貢", "將軍澳", "坑口", "寶琳", "康城", "調景嶺"],
  "97": ["沙田", "大圍", "馬鞍山"],
  "98": ["東涌", "離島", "愉景灣", "馬灣"],
};

export function schoolNetNumber(label: string): string | undefined {
  return label.match(/(\d{2})校網/)?.[1];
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
    `(?:^|[\\s|,，|｜/／-])${escapeRegExp(district)}(?:$|[\\s|,，|｜/／-])`
  );
  if (pattern.test(text)) return true;
  if (text.startsWith(district)) {
    const rest = text.slice(district.length);
    return rest === "" || /^[\s|,，|｜/／-]/.test(rest);
  }
  return false;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}