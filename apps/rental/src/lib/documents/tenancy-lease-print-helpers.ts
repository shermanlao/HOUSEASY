import { PRINT_UNDERLINE_HTML, printText } from './tenancy-print-format';

export type OwnerUserForPrint = { userId?: string; user: { name: string | null } };

/** Schedule I landlord name: property owner account display name (User.name), not lease JSON 中/英文姓名. */
export function resolveLandlordDisplayNameFromOwners(
  owners: OwnerUserForPrint[] | null | undefined
): string {
  const list = [...(owners ?? [])].sort((a, b) =>
    String(a.userId ?? '').localeCompare(String(b.userId ?? ''))
  );
  const names = list
    .map((o) => o.user.name?.trim())
    .filter((n): n is string => Boolean(n));
  if (names.length === 0) return '';
  return names.join(' / ');
}

export type BankPaymentForPrint = {
  bank: string | null;
  account: string | null;
  beneficiaryNameChinese: string | null;
  beneficiaryNameEnglish: string | null;
};

function payeeLines(p: BankPaymentForPrint): string {
  const chi = p.beneficiaryNameChinese?.trim() ?? '';
  const eng = p.beneficiaryNameEnglish?.trim() ?? '';
  if (chi && eng) return `${escapeHtml(chi)}<br>${escapeHtml(eng)}`;
  const one = chi || eng;
  return one ? escapeHtml(one) : PRINT_UNDERLINE_HTML;
}

/** Labeled multi-line bank block for Schedule II (multiple accounts when applicable). */
export function formatLeaseBankAccountsHtml(payments: BankPaymentForPrint[]): string {
  const valid = payments.filter(
    (p) =>
      p.bank?.trim() ||
      p.account?.trim() ||
      p.beneficiaryNameChinese?.trim() ||
      p.beneficiaryNameEnglish?.trim()
  );
  if (valid.length === 0) return PRINT_UNDERLINE_HTML;

  return valid
    .map((p, i) => {
      const heading =
        valid.length > 1
          ? `<p style="margin-top:${i === 0 ? 0 : 10}px;"><strong>戶口 ${i + 1} Account ${i + 1}</strong></p>`
          : '';
      return `${heading}
<div class="lease-bank-account">
<p class="lease-no-split"><strong>銀行 Bank：</strong>${printText(p.bank)}</p>
<p class="lease-no-split"><strong>戶口號碼 Account No.：</strong>${printText(p.account)}</p>
<p class="lease-no-split"><strong>收款人 Payee：</strong>${payeeLines(p)}</p>
</div>`;
    })
    .join('');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LEASE_APPLIANCE_LABELS: Record<string, { zh: string; en: string }> = {
  抽油煙機: { zh: '抽油煙機', en: 'Range Hood' },
  煮食爐: { zh: '煮食爐', en: 'Cooking Stove' },
  微波爐: { zh: '微波爐', en: 'Microwave' },
  窗口式冷氣機: { zh: '窗口式冷氣機', en: 'Window Type Air Conditioner' },
  分機式冷氣機: { zh: '分體式冷氣機', en: 'Split Type Air-Conditioner' },
  分體式冷氣機: { zh: '分體式冷氣機', en: 'Split Type Air-Conditioner' },
  雪櫃: { zh: '雪櫃', en: 'Refrigerator' },
  洗衣機: { zh: '洗衣機', en: 'Washing Machine' },
  電視機: { zh: '電視機', en: 'Television' },
  熱水爐: { zh: '熱水爐', en: 'Water Heater' },
  抽氣扇: { zh: '抽氣扇', en: 'Exhaust Fan' },
  床架: { zh: '床架', en: 'Bed Frame' },
  床褥: { zh: '床褥', en: 'Mattress' },
};

/** Preset keys shown in Schedule II appliance grid (matches lease form EQUIPMENT_PRESET). */
export const LEASE_PRESET_APPLIANCE_KEYS = [
  '抽油煙機',
  '煮食爐',
  '微波爐',
  '窗口式冷氣機',
  '雪櫃',
  '洗衣機',
  '電視機',
  '分機式冷氣機',
  '熱水爐',
  '抽氣扇',
  '床架',
  '床褥',
] as const;

export type ApplianceTableRow = { zh: string; en: string; count: number };

export function buildApplianceTableRows(
  applianceCounts: Record<string, number>
): ApplianceTableRow[] {
  return LEASE_PRESET_APPLIANCE_KEYS.map((key) => ({
    zh: LEASE_APPLIANCE_LABELS[key]?.zh ?? key,
    en: LEASE_APPLIANCE_LABELS[key]?.en ?? key,
    count: applianceCounts[key] ?? 0,
  }));
}

/** Items with known labels not in the preset grid are listed under 「其他電器或家俬」. */
export function partitionInventoryForAppliances(
  inventory: { name: string; quantity?: number; condition?: string }[]
): {
  applianceCounts: Record<string, number>;
  otherInventory: typeof inventory;
} {
  const applianceCounts: Record<string, number> = {};
  const otherInventory: typeof inventory = [];
  const presetSet = new Set<string>(LEASE_PRESET_APPLIANCE_KEYS);

  for (const item of inventory) {
    if (presetSet.has(item.name)) {
      applianceCounts[item.name] = (applianceCounts[item.name] ?? 0) + (item.quantity ?? 1);
    } else {
      otherInventory.push(item);
    }
  }
  return { applianceCounts, otherInventory };
}