/** Whole-property rental uses the convention room name「全單位」or tenant flag isWholeUnit. */
export function isWholePropertyRoom(room: { name: string }, tenant?: { isWholeUnit: boolean } | null): boolean {
  if (tenant?.isWholeUnit) return true;
  return room.name.trim() === '全單位';
}

export function rentalScopeLabel(
  room: { name: string },
  tenant?: { isWholeUnit: boolean } | null
): '成個物業出租' | '分間出租' {
  return isWholePropertyRoom(room, tenant) ? '成個物業出租' : '分間出租';
}