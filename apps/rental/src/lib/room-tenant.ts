/** Active in-room tenant for IA forms ported from RentalEasy `room.tenant`. */
export function activeRoomTenant<
  T extends { isActive: boolean; id: string; nameChinese: string; nameEnglish: string },
>(tenants: T[]): T | null {
  return tenants.find((t) => t.isActive) ?? null;
}