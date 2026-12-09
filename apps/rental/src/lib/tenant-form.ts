/** Shared validation and parsing for tenant create/update forms. */

export function normalizeTenantNames(
  nameChinese: FormDataEntryValue | null,
  nameEnglish: FormDataEntryValue | null
): { nameChinese: string; nameEnglish: string } {
  const asString = (v: FormDataEntryValue | null) =>
    typeof v === 'string' ? v.trim() : '';
  return {
    nameChinese: asString(nameChinese),
    nameEnglish: asString(nameEnglish),
  };
}

/** Returns a user-facing error message, or null if valid. */
export function validateTenantFormFields(opts: {
  roomId?: FormDataEntryValue | null;
  nameChinese: string;
  nameEnglish: string;
  phone: FormDataEntryValue | null;
  requireRoom?: boolean;
}): string | null {
  const { roomId, nameChinese, nameEnglish, phone, requireRoom = true } = opts;
  const phoneStr = typeof phone === 'string' ? phone.trim() : '';
  const roomStr = typeof roomId === 'string' ? roomId.trim() : '';

  if (requireRoom && !roomStr) return '請選擇房間';
  if (!phoneStr) return '請填寫電話';
  if (!nameChinese && !nameEnglish) return '請填寫中文或英文姓名其中一項';
  return null;
}

export type TenantExtendedFields = {
  isWholeUnit: boolean;
  startDate?: Date;
  monthlyRent?: number | null;
};

export function parseTenantExtendedFields(formData: FormData): TenantExtendedFields {
  const isWholeUnit =
    formData.get('isWholeUnit') === '1' || formData.get('isWholeUnit') === 'true';
  const startDateStr = formData.get('startDate');
  const monthlyRentStr = formData.get('monthlyRent');

  const result: TenantExtendedFields = { isWholeUnit };

  if (typeof startDateStr === 'string' && startDateStr.trim()) {
    const d = new Date(startDateStr);
    if (!isNaN(d.getTime())) result.startDate = d;
  }

  if (monthlyRentStr !== null) {
    const raw = typeof monthlyRentStr === 'string' ? monthlyRentStr : '';
    if (raw === '') {
      result.monthlyRent = null;
    } else {
      const monthlyRent = parseFloat(raw);
      result.monthlyRent = isNaN(monthlyRent) ? null : monthlyRent;
    }
  }

  return result;
}