/** Shared helpers for HK residential tenancy agreement print + forms */

export type FeeParty = 'landlord' | 'tenant' | 'included';

export type FeeKey =
  | 'managementFee'
  | 'governmentRate'
  | 'governmentRent'
  | 'electricity'
  | 'water'
  | 'gas';

export const FEE_ROWS: { key: FeeKey; zh: string; en: string }[] = [
  { key: 'managementFee', zh: '管理費', en: 'Management Fee' },
  { key: 'governmentRate', zh: '差餉', en: 'Government Rate' },
  { key: 'governmentRent', zh: '地租', en: 'Government Rent' },
  { key: 'electricity', zh: '電費', en: 'Electricity Bill' },
  { key: 'water', zh: '水費', en: 'Water Bill' },
  { key: 'gas', zh: '煤氣費', en: 'Gas Bill' },
];

export const DEFAULT_FEE_RESPONSIBILITIES: Record<FeeKey, FeeParty> = {
  managementFee: 'landlord',
  governmentRate: 'landlord',
  governmentRent: 'landlord',
  electricity: 'tenant',
  water: 'tenant',
  gas: 'tenant',
};

export function feePartyLabel(party: FeeParty): { zh: string; en: string } {
  switch (party) {
    case 'landlord':
      return { zh: '業主負責', en: 'Landlord' };
    case 'tenant':
      return { zh: '租客負責', en: 'Tenant' };
    case 'included':
      return { zh: '包括在租金內', en: 'Included in rent' };
  }
}

export function ordinalDayEn(day: number): string {
  const d = Math.min(31, Math.max(1, Math.floor(day) || 1));
  const suffix =
    d % 10 === 1 && d !== 11
      ? 'st'
      : d % 10 === 2 && d !== 12
        ? 'nd'
        : d % 10 === 3 && d !== 13
          ? 'rd'
          : 'th';
  return `${d}${suffix}`;
}

export type InventoryItem = {
  name: string;
  quantity?: number;
  condition?: string;
  handoverDate?: string;
};

export function parseInventoryFromEquipment(equipment: unknown): InventoryItem[] {
  if (!equipment || typeof equipment !== 'object') return [];
  const items = (equipment as { items?: unknown[] }).items ?? [];
  const result: InventoryItem[] = [];
  for (const raw of items) {
    if (typeof raw === 'string') {
      result.push({ name: raw, quantity: 1 });
    } else if (raw && typeof raw === 'object' && 'name' in raw) {
      const o = raw as Record<string, unknown>;
      result.push({
        name: String(o.name ?? ''),
        quantity: o.quantity != null ? Number(o.quantity) : 1,
        condition: o.condition != null ? String(o.condition) : undefined,
        handoverDate: o.handoverDate != null ? String(o.handoverDate) : undefined,
      });
    }
  }
  return result.filter((i) => i.name);
}

export type PaymentReceipt = { amount: number; checkNo?: string };

/** N payment confirmations; merges legacy rentReceived1/2 fields. */
export function parsePaymentReceipts(schedule2: unknown): PaymentReceipt[] {
  if (!schedule2 || typeof schedule2 !== 'object' || Array.isArray(schedule2)) return [];
  const s2 = schedule2 as Record<string, unknown>;
  const raw = s2.paymentReceipts;
  if (Array.isArray(raw) && raw.length > 0) {
    const out: PaymentReceipt[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const amount = o.amount != null ? Number(o.amount) : NaN;
      if (Number.isNaN(amount)) continue;
      const checkNo = o.checkNo != null ? String(o.checkNo).trim() : '';
      out.push(checkNo ? { amount, checkNo } : { amount });
    }
    return out;
  }
  const legacy: PaymentReceipt[] = [];
  if (s2.rentReceived1 != null && !Number.isNaN(Number(s2.rentReceived1))) {
    legacy.push({
      amount: Number(s2.rentReceived1),
      checkNo: s2.rentReceived1CheckNo != null ? String(s2.rentReceived1CheckNo).trim() : undefined,
    });
  }
  if (s2.rentReceived2 != null && !Number.isNaN(Number(s2.rentReceived2))) {
    legacy.push({
      amount: Number(s2.rentReceived2),
      checkNo: s2.rentReceived2CheckNo != null ? String(s2.rentReceived2CheckNo).trim() : undefined,
    });
  }
  return legacy;
}

export function parseKeysPhotos(schedule2: unknown): string[] {
  if (!schedule2 || typeof schedule2 !== 'object' || Array.isArray(schedule2)) return [];
  const raw = (schedule2 as Record<string, unknown>).keysPhotos;
  if (!Array.isArray(raw)) return [];
  return raw.map((k) => String(k).trim()).filter(Boolean);
}

export function parseMeterReadings(reading: unknown): { name: string; value: string }[] {
  if (!reading || typeof reading !== 'object' || Array.isArray(reading)) return [];
  return Object.entries(reading as Record<string, unknown>)
    .map(([name, val]) => ({ name, value: String(val ?? '') }))
    .filter((r) => r.name && r.value.trim() !== '');
}

export function mergeFeeResponsibilities(
  fromJson: Record<string, unknown> | null | undefined
): Record<FeeKey, FeeParty> {
  const src = fromJson?.feeResponsibilities as Partial<Record<FeeKey, FeeParty>> | undefined;
  const out = { ...DEFAULT_FEE_RESPONSIBILITIES };
  if (src && typeof src === 'object') {
    for (const row of FEE_ROWS) {
      const v = src[row.key];
      if (v === 'landlord' || v === 'tenant' || v === 'included') out[row.key] = v;
    }
  }
  return out;
}

export function addDays(isoDate: string, days: number): Date | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + days);
  return d;
}

export function addMonths(isoDate: string, months: number): Date | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d;
}

export function formatDeadlineHint(signDate: Date | string | null | undefined, days: number, months?: number): string | null {
  if (!signDate) return null;
  const base = typeof signDate === 'string' ? signDate.slice(0, 10) : signDate.toISOString().slice(0, 10);
  const deadline =
    months != null
      ? addMonths(base, months)
      : addDays(base, days);
  if (!deadline) return null;
  return deadline.toLocaleDateString('zh-Hant');
}