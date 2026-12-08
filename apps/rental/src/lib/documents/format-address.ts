/**
 * Format property address with optional room suffix.
 * - 全單位 (whole unit): base address only
 * - Room (e.g. "A"): append "A房" (Chinese), " ROOM A" (English)
 */
export function formatAddress(
  addressChinese: string,
  addressEnglish: string,
  roomName: string,
  isWholeUnit: boolean
): { addressChinese: string; addressEnglish: string } {
  if (isWholeUnit) {
    return { addressChinese, addressEnglish };
  }
  return {
    addressChinese: addressChinese + roomName + '房',
    addressEnglish: addressEnglish + ' ROOM ' + roomName,
  };
}
