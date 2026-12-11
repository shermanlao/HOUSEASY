const CJK_ROOM_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
};

/** Parse room count from title/description; ignores price-like "$190002房". */
export function parseRoomsFromListingText(text: string): number | null {
  if (!text) return null;
  const digitMatch = text.match(/(?<![\d$])(\d{1,2})\s*房/);
  if (digitMatch) {
    const n = parseInt(digitMatch[1], 10);
    if (n >= 0 && n <= 20) return n;
  }
  const cjkMatch = text.match(/([一二兩三四五六])\s*房/);
  if (cjkMatch) {
    return CJK_ROOM_MAP[cjkMatch[1]] ?? null;
  }
  if (/開放式|開則/.test(text)) return 0;
  return null;
}

export function titleImpliesMultipleRooms(title: string | null | undefined): boolean {
  if (!title) return false;
  return /[一二兩三四五六]\s*房|\d+\s*房/.test(title) && !/開放式/.test(title);
}

export function titleImpliesStudio(title: string | null | undefined): boolean {
  if (!title) return false;
  return /開放式|開則|studio/i.test(title);
}