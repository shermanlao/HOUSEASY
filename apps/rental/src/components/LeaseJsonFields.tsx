'use client';

import {
  DEFAULT_FEE_RESPONSIBILITIES,
  FEE_ROWS,
  type FeeKey,
  type FeeParty,
} from '@/lib/documents/lease-document-utils';

/** Preset meter types for 錶數 (reading) */
const READING_PRESET = ['電費', '水費'] as const;

/** Preset equipment items (matches HK tenancy agreement Schedule II) */
const EQUIPMENT_PRESET = [
  '抽油煙機',
  '煮食爐',
  '微波爐',
  '窗口式冷氣機',
  '分機式冷氣機',
  '雪櫃',
  '洗衣機',
  '電視機',
  '熱水爐',
  '抽氣扇',
  '床架',
  '床褥',
] as const;

export type ReadingRecord = { name: string; details: string };
export type EquipmentRecord = {
  name: string;
  quantity?: string;
  condition?: string;
  handoverDate?: string;
};
export type KeyValueRecord = { name: string; details: string };

/** 錶數 - key-value with preset 電費, 水費 */
export function ReadingField({
  records,
  onChange,
}: {
  records: ReadingRecord[];
  onChange: (records: ReadingRecord[]) => void;
}) {
  const update = (i: number, field: 'name' | 'details', val: string) => {
    const next = [...records];
    if (!next[i]) next[i] = { name: '', details: '' };
    next[i] = { ...next[i], [field]: val };
    onChange(next);
  };
  const add = () => onChange([...records, { name: '', details: '' }]);
  const remove = (i: number) => onChange(records.filter((_, idx) => idx !== i));

  return (
    <div className="form-group">
      <label>錶數</label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {READING_PRESET.map((p) => {
          const rec = records.find((r) => r.name === p);
          const details = rec?.details ?? '';
          return (
            <div key={p} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <span style={{ minWidth: '4rem' }}>{p}</span>
              <input
                type="text"
                placeholder="讀數"
                value={details}
                onChange={(e) => {
                  const next = records.filter((r) => r.name !== p);
                  if (e.target.value) next.push({ name: p, details: e.target.value });
                  onChange(next);
                }}
                style={{ flex: 1 }}
              />
            </div>
          );
        })}
        {records
          .filter((r) => !READING_PRESET.includes(r.name as any))
          .map((r, i) => (
            <div key={`custom-${i}`} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="text"
                placeholder="項目名稱"
                value={r.name}
                onChange={(e) => update(records.findIndex((x) => x === r), 'name', e.target.value)}
                style={{ width: '6rem' }}
              />
              <input
                type="text"
                placeholder="讀數"
                value={r.details}
                onChange={(e) => update(records.findIndex((x) => x === r), 'details', e.target.value)}
                style={{ flex: 1 }}
              />
              <button type="button" className="btn" style={{ padding: '0.25rem 0.5rem' }} onClick={() => remove(records.findIndex((x) => x === r))}>
                刪除
              </button>
            </div>
          ))}
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={add}>
          + 新增項目
        </button>
      </div>
    </div>
  );
}

/** 設備 - preset array with add/delete */
export function EquipmentField({
  records,
  onChange,
}: {
  records: EquipmentRecord[];
  onChange: (records: EquipmentRecord[]) => void;
}) {
  const add = (name: string) => {
    if (records.some((r) => r.name === name)) return;
    onChange([...records, { name, quantity: '1' }]);
  };
  const remove = (i: number) => onChange(records.filter((_, idx) => idx !== i));
  const update = (i: number, field: keyof EquipmentRecord, val: string) => {
    const next = [...records];
    next[i] = { ...next[i], [field]: val };
    onChange(next);
  };

  const selectedNames = new Set(records.map((r) => r.name));
  const unselectedPreset = EQUIPMENT_PRESET.filter((p) => !selectedNames.has(p));

  return (
    <div className="form-group">
      <label>設備／附表三清單 Schedule III inventory</label>
      <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
        列印於附表三：項目、數量、狀況及移交日期
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {records.map((r, i) => (
          <div
            key={`${r.name}-${i}`}
            style={{ display: 'grid', gridTemplateColumns: '1fr 4rem 1fr 9rem auto', gap: '0.5rem', alignItems: 'center' }}
          >
            <span>{r.name}</span>
            <input
              type="number"
              min="1"
              title="數量"
              placeholder="1"
              value={r.quantity ?? '1'}
              onChange={(e) => update(i, 'quantity', e.target.value)}
            />
            <input
              type="text"
              placeholder="狀況（如：良好）"
              value={r.condition ?? ''}
              onChange={(e) => update(i, 'condition', e.target.value)}
            />
            <input
              type="date"
              title="移交日期"
              value={r.handoverDate ?? ''}
              onChange={(e) => update(i, 'handoverDate', e.target.value)}
            />
            <button type="button" className="btn" style={{ padding: '0.25rem 0.5rem' }} onClick={() => remove(i)}>
              刪除
            </button>
          </div>
        ))}
        {unselectedPreset.length > 0 && (
          <select
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              if (v) add(v);
              e.target.value = '';
            }}
          >
            <option value="">+ 從預設新增</option>
            {unselectedPreset.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            const name = window.prompt('輸入設備名稱');
            if (name?.trim()) add(name.trim());
          }}
        >
          + 自訂新增
        </button>
      </div>
    </div>
  );
}

/** 業主 - nameChinese, nameEnglish, address, hkid, phone (for tenancy agreement) */
export function LandlordField({
  nameChinese,
  nameEnglish,
  address,
  hkid,
  phone,
  onChange,
}: {
  nameChinese: string;
  nameEnglish: string;
  address?: string;
  hkid?: string;
  phone?: string;
  onChange: (data: { nameChinese: string; nameEnglish: string; address?: string; hkid?: string; phone?: string }) => void;
}) {
  return (
    <div className="form-group">
      <label>業主（供租約文件使用）</label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ minWidth: '5rem' }}>中文姓名</span>
          <input
            type="text"
            placeholder="例如：張三"
            value={nameChinese}
            onChange={(e) => onChange({ nameChinese: e.target.value, nameEnglish, address, hkid, phone })}
            style={{ flex: 1 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ minWidth: '5rem' }}>英文姓名</span>
          <input
            type="text"
            placeholder="例如：Cheung Sam"
            value={nameEnglish}
            onChange={(e) => onChange({ nameChinese, nameEnglish: e.target.value, address, hkid, phone })}
            style={{ flex: 1 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ minWidth: '5rem' }}>聯絡地址</span>
          <input
            type="text"
            placeholder="例如：九龍塘開心街15號開心大廈12樓A室"
            value={address ?? ''}
            onChange={(e) => onChange({ nameChinese, nameEnglish, address: e.target.value, hkid, phone })}
            style={{ flex: 1 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ minWidth: '5rem' }}>身份證號</span>
          <input
            type="text"
            placeholder="例如：A123456(7)"
            value={hkid ?? ''}
            onChange={(e) => onChange({ nameChinese, nameEnglish, address, hkid: e.target.value, phone })}
            style={{ flex: 1 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ minWidth: '5rem' }}>電話</span>
          <input
            type="text"
            placeholder="例如：98765432"
            value={phone ?? ''}
            onChange={(e) => onChange({ nameChinese, nameEnglish, address, hkid, phone: e.target.value })}
            style={{ flex: 1 }}
          />
        </div>
      </div>
    </div>
  );
}

/** 額外資料 - key-value with add/delete */
export function ExtraDataField({
  records,
  onChange,
}: {
  records: KeyValueRecord[];
  onChange: (records: KeyValueRecord[]) => void;
}) {
  const update = (i: number, field: 'name' | 'details', val: string) => {
    const next = [...records];
    next[i] = { ...next[i], [field]: val };
    onChange(next);
  };
  const add = () => onChange([...records, { name: '', details: '' }]);
  const remove = (i: number) => onChange(records.filter((_, idx) => idx !== i));

  return (
    <div className="form-group">
      <label>額外資料</label>
      <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>供租約文件使用，如身份證號、地址等</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {records.map((r, i) => (
          <div key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="項目名稱（如：身份證）"
              value={r.name}
              onChange={(e) => update(i, 'name', e.target.value)}
              style={{ width: '8rem' }}
            />
            <input
              type="text"
              placeholder="內容"
              value={r.details}
              onChange={(e) => update(i, 'details', e.target.value)}
              style={{ flex: 1 }}
            />
            <button type="button" className="btn" style={{ padding: '0.25rem 0.5rem' }} onClick={() => remove(i)}>
              刪除
            </button>
          </div>
        ))}
        <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={add}>
          + 新增項目
        </button>
      </div>
    </div>
  );
}

/** Parse reading JSON to records */
export function parseReadingJson(json: string | null | undefined): ReadingRecord[] {
  if (!json?.trim()) return [];
  try {
    const obj = JSON.parse(json) as Record<string, unknown>;
    return Object.entries(obj).map(([name, val]) => ({ name, details: String(val ?? '') }));
  } catch {
    return [];
  }
}

/** Records to reading JSON */
export function toReadingJson(records: ReadingRecord[]): string {
  const obj: Record<string, string | number> = {};
  for (const r of records) {
    if (!r.name) continue;
    const num = parseFloat(r.details);
    obj[r.name] = isNaN(num) ? r.details : num;
  }
  if (Object.keys(obj).length === 0) return '';
  return JSON.stringify(obj);
}

/** Parse equipment JSON to records */
export function parseEquipmentJson(json: string | null | undefined): EquipmentRecord[] {
  if (!json?.trim()) return [];
  try {
    const parsed = JSON.parse(json) as { items?: unknown[] } | string[];
    const items = Array.isArray(parsed) ? parsed : parsed?.items ?? [];
    return items.map((raw) => {
      if (typeof raw === 'string') return { name: raw, quantity: '1' };
      const o = raw as Record<string, unknown>;
      return {
        name: String(o.name ?? ''),
        quantity: o.quantity != null ? String(o.quantity) : '1',
        condition: o.condition != null ? String(o.condition) : undefined,
        handoverDate: o.handoverDate != null ? String(o.handoverDate) : undefined,
      };
    }).filter((r) => r.name);
  } catch {
    return [];
  }
}

/** Records to equipment JSON */
export function toEquipmentJson(records: EquipmentRecord[]): string {
  if (records.length === 0) return '';
  const items = records
    .filter((r) => r.name)
    .map((r) => {
      const qty = r.quantity != null && r.quantity !== '' ? parseInt(r.quantity, 10) : 1;
      const base: Record<string, unknown> = { name: r.name, quantity: isNaN(qty) ? 1 : qty };
      if (r.condition?.trim()) base.condition = r.condition.trim();
      if (r.handoverDate?.trim()) base.handoverDate = r.handoverDate.trim();
      return base;
    });
  return JSON.stringify({ items });
}

/** Parse landlord JSON */
export function parseLandlordJson(
  json: string | null | undefined
): { nameChinese: string; nameEnglish: string; address?: string; hkid?: string; phone?: string } {
  if (!json?.trim()) return { nameChinese: '', nameEnglish: '' };
  try {
    const obj = JSON.parse(json) as { nameChinese?: string; nameEnglish?: string; address?: string; hkid?: string; phone?: string };
    return {
      nameChinese: obj.nameChinese ?? '',
      nameEnglish: obj.nameEnglish ?? '',
      address: obj.address ?? '',
      hkid: obj.hkid ?? '',
      phone: obj.phone ?? '',
    };
  } catch {
    return { nameChinese: '', nameEnglish: '' };
  }
}

/** Landlord to JSON */
export function toLandlordJson(data: {
  nameChinese: string;
  nameEnglish: string;
  address?: string;
  hkid?: string;
  phone?: string;
}): string {
  if (!data.nameChinese && !data.nameEnglish) return '';
  return JSON.stringify({
    nameChinese: data.nameChinese || '',
    nameEnglish: data.nameEnglish || '',
    ...(data.address && { address: data.address }),
    ...(data.hkid && { hkid: data.hkid }),
    ...(data.phone && { phone: data.phone }),
  });
}

/** Parse extra data (tenant) JSON to records */
export function parseExtraDataJson(json: string | null | undefined): KeyValueRecord[] {
  if (!json?.trim()) return [];
  try {
    const obj = JSON.parse(json) as Record<string, unknown>;
    return Object.entries(obj).map(([name, val]) => ({ name, details: String(val ?? '') }));
  } catch {
    return [];
  }
}

/** Records to extra data JSON */
export function toExtraDataJson(records: KeyValueRecord[]): string {
  const obj: Record<string, string> = {};
  for (const r of records) if (r.name) obj[r.name] = r.details;
  if (Object.keys(obj).length === 0) return '';
  return JSON.stringify(obj);
}

export type FeeResponsibilities = Record<FeeKey, FeeParty>;

/** Schedule II data for HK tenancy agreement */
export interface Schedule2Data {
  rentReceived1?: string;
  rentReceived1CheckNo?: string;
  rentReceived2?: string;
  rentReceived2CheckNo?: string;
  keysCount?: string;
  keyCardsCount?: string;
  carParkIncluded?: boolean;
  carParkDetails?: string;
  rentFreeFrom?: string;
  rentFreeTo?: string;
  noticeMonths?: string;
  rentInLieuMonths?: string;
  noticeNotBeforeMonths?: string;
  feeResponsibilities?: Partial<FeeResponsibilities>;
}

export function defaultFeeResponsibilities(): FeeResponsibilities {
  return { ...DEFAULT_FEE_RESPONSIBILITIES };
}

/** Schedule II fields - receipt amounts, keys, car park, rent-free, early termination */
export function Schedule2Field({
  data,
  onChange,
}: {
  data: Schedule2Data;
  onChange: (data: Schedule2Data) => void;
}) {
  const update = (k: keyof Schedule2Data, v: string | boolean | undefined) => {
    onChange({ ...data, [k]: v });
  };
  const fees: FeeResponsibilities = { ...DEFAULT_FEE_RESPONSIBILITIES, ...data.feeResponsibilities };
  const setFee = (key: FeeKey, party: FeeParty) => {
    onChange({ ...data, feeResponsibilities: { ...fees, [key]: party } });
  };

  return (
    <div className="form-group">
      <label>租約附表欄位（列印用）</label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ border: '1px solid #ddd', padding: '0.75rem', borderRadius: '6px' }}>
          <strong style={{ fontSize: '0.875rem' }}>附表一：包括車位（Schedule I）</strong>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="checkbox"
                checked={data.carParkIncluded ?? false}
                onChange={(e) => update('carParkIncluded', e.target.checked)}
              />
              包括車位 Car park included
            </label>
            {(data.carParkIncluded ?? false) && (
              <input
                type="text"
                placeholder="車位詳情"
                value={data.carParkDetails ?? ''}
                onChange={(e) => update('carParkDetails', e.target.value)}
                style={{ flex: 1, minWidth: '120px' }}
              />
            )}
          </div>
        </div>
        <div style={{ border: '1px solid #ddd', padding: '0.75rem', borderRadius: '6px' }}>
          <strong style={{ fontSize: '0.875rem' }}>簽署確認：業主收到款項（列印於業主簽名欄）</strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.5rem' }}>
            <div>
              <label style={{ fontSize: '0.8125rem' }}>第一筆 (如按金) HK$</label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0"
                value={data.rentReceived1 ?? ''}
                onChange={(e) => update('rentReceived1', e.target.value)}
                style={{ width: '100%' }}
              />
              <input
                type="text"
                placeholder="支票號碼 (如有)"
                value={data.rentReceived1CheckNo ?? ''}
                onChange={(e) => update('rentReceived1CheckNo', e.target.value)}
                style={{ width: '100%', marginTop: '0.25rem', fontSize: '0.875rem' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.8125rem' }}>第二筆 (如首月租金) HK$</label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0"
                value={data.rentReceived2 ?? ''}
                onChange={(e) => update('rentReceived2', e.target.value)}
                style={{ width: '100%' }}
              />
              <input
                type="text"
                placeholder="支票號碼 (如有)"
                value={data.rentReceived2CheckNo ?? ''}
                onChange={(e) => update('rentReceived2CheckNo', e.target.value)}
                style={{ width: '100%', marginTop: '0.25rem', fontSize: '0.875rem' }}
              />
            </div>
          </div>
        </div>
        <div style={{ border: '1px solid #ddd', padding: '0.75rem', borderRadius: '6px' }}>
          <strong style={{ fontSize: '0.875rem' }}>簽署確認：鎖匙／匙卡（列印於租客簽名欄）</strong>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
          <span style={{ minWidth: '5rem' }}>鎖匙 Keys</span>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={data.keysCount ?? ''}
            onChange={(e) => update('keysCount', e.target.value)}
            style={{ width: '4rem' }}
          />
          <span style={{ minWidth: '5rem' }}>匙卡 Key cards</span>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={data.keyCardsCount ?? ''}
            onChange={(e) => update('keyCardsCount', e.target.value)}
            style={{ width: '4rem' }}
          />
          </div>
        </div>
        <div style={{ border: '1px solid #ddd', padding: '0.75rem', borderRadius: '6px' }}>
          <strong style={{ fontSize: '0.875rem' }}>附表二 · 2. 各項費用負責（Schedule II）</strong>
          <table className="table" style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
            <thead>
              <tr>
                <th>項目</th>
                <th>業主</th>
                <th>租客</th>
                <th>包括在租金內</th>
              </tr>
            </thead>
            <tbody>
              {FEE_ROWS.map((row) => (
                <tr key={row.key}>
                  <td>
                    {row.zh} / {row.en}
                  </td>
                  {(['landlord', 'tenant', 'included'] as FeeParty[]).map((party) => (
                    <td key={party} style={{ textAlign: 'center' }}>
                      <input
                        type="radio"
                        name={`fee-${row.key}`}
                        checked={fees[row.key] === party}
                        onChange={() => setFee(row.key, party)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ border: '1px solid #ddd', padding: '0.75rem', borderRadius: '6px' }}>
          <strong style={{ fontSize: '0.875rem' }}>附表二 · 其他條款</strong>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
          <span style={{ minWidth: '5rem' }}>免租期 Rent-free</span>
          <input
            type="date"
            value={data.rentFreeFrom ?? ''}
            onChange={(e) => update('rentFreeFrom', e.target.value)}
          />
          <span>至</span>
          <input
            type="date"
            value={data.rentFreeTo ?? ''}
            onChange={(e) => update('rentFreeTo', e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ minWidth: '5rem' }}>提早解約 Early termination</span>
          <input
            type="number"
            min="1"
            placeholder="1"
            value={data.noticeMonths ?? ''}
            onChange={(e) => update('noticeMonths', e.target.value)}
            style={{ width: '3rem' }}
          />
          <span>個月通知</span>
          <input
            type="number"
            min="1"
            placeholder="1"
            value={data.rentInLieuMonths ?? ''}
            onChange={(e) => update('rentInLieuMonths', e.target.value)}
            style={{ width: '3rem' }}
          />
          <span>個月租金代通知金，通知不得早於</span>
          <input
            type="number"
            min="1"
            placeholder="11"
            value={data.noticeNotBeforeMonths ?? ''}
            onChange={(e) => update('noticeNotBeforeMonths', e.target.value)}
            style={{ width: '3rem' }}
          />
          <span>個月</span>
        </div>
        </div>
      </div>
    </div>
  );
}

export type StampDutyStatus = 'not_started' | 'stamped';
export type Cr109Status = 'not_started' | 'submitted';

/** Stamp duty + CR109 tracking (internal status, not printed on agreement) */
export function LeaseComplianceField({
  stampDutyStatus,
  cr109Status,
  signDate,
  onChange,
}: {
  stampDutyStatus: StampDutyStatus;
  cr109Status: Cr109Status;
  signDate: string;
  onChange: (data: { stampDutyStatus: StampDutyStatus; cr109Status: Cr109Status }) => void;
}) {
  const stampDeadline = signDate
    ? (() => {
        const d = new Date(signDate);
        if (Number.isNaN(d.getTime())) return null;
        d.setDate(d.getDate() + 30);
        return d.toLocaleDateString('zh-Hant');
      })()
    : null;
  const cr109Deadline = signDate
    ? (() => {
        const d = new Date(signDate);
        if (Number.isNaN(d.getTime())) return null;
        d.setMonth(d.getMonth() + 1);
        return d.toLocaleDateString('zh-Hant');
      })()
    : null;

  return (
    <div className="form-group">
      <label>印花稅及 CR109 狀態</label>
      <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
        簽署後一般須於 30 日內加蓋印花；CR109 須於一個月內提交（僅供內部追蹤，不列印於租約）。
      </p>
      {signDate && (
        <p style={{ fontSize: '0.8125rem', marginBottom: '0.5rem' }}>
          {stampDeadline && <>建議印花期限：{stampDeadline}</>}
          {stampDeadline && cr109Deadline && ' · '}
          {cr109Deadline && <>建議 CR109 期限：{cr109Deadline}</>}
        </p>
      )}
      {!signDate && (
        <p style={{ fontSize: '0.8125rem', color: 'var(--muted)', marginBottom: '0.5rem' }}>
          請填寫簽署日期以顯示建議期限
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ minWidth: '7rem' }}>印花稅 Stamp duty</span>
          <select
            name="stampDutyStatus"
            value={stampDutyStatus}
            onChange={(e) =>
              onChange({ stampDutyStatus: e.target.value as StampDutyStatus, cr109Status })
            }
          >
            <option value="not_started">未開始 / Not started</option>
            <option value="stamped">已加蓋印花 / Stamped</option>
          </select>
          {stampDutyStatus === 'not_started' && signDate && (
            <span style={{ color: 'var(--warning, #b45309)', fontSize: '0.8125rem' }}>待處理</span>
          )}
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ minWidth: '7rem' }}>表格 CR109</span>
          <select
            name="cr109Status"
            value={cr109Status}
            onChange={(e) =>
              onChange({ stampDutyStatus, cr109Status: e.target.value as Cr109Status })
            }
          >
            <option value="not_started">未開始 / Not started</option>
            <option value="submitted">已提交 / Submitted</option>
          </select>
          {cr109Status === 'not_started' && signDate && (
            <span style={{ color: 'var(--warning, #b45309)', fontSize: '0.8125rem' }}>待提交</span>
          )}
        </label>
      </div>
    </div>
  );
}

/** Parse schedule2 JSON */
export function parseSchedule2Json(json: string | null | undefined): Schedule2Data {
  if (!json?.trim()) return {};
  try {
    const obj = JSON.parse(json) as Record<string, unknown>;
    return {
      rentReceived1: obj.rentReceived1 != null ? String(obj.rentReceived1) : undefined,
      rentReceived1CheckNo: obj.rentReceived1CheckNo != null ? String(obj.rentReceived1CheckNo) : undefined,
      rentReceived2: obj.rentReceived2 != null ? String(obj.rentReceived2) : undefined,
      rentReceived2CheckNo: obj.rentReceived2CheckNo != null ? String(obj.rentReceived2CheckNo) : undefined,
      keysCount: obj.keysCount != null ? String(obj.keysCount) : undefined,
      keyCardsCount: obj.keyCardsCount != null ? String(obj.keyCardsCount) : undefined,
      carParkIncluded: obj.carParkIncluded === true,
      carParkDetails: obj.carParkDetails != null ? String(obj.carParkDetails) : undefined,
      rentFreeFrom: obj.rentFreeFrom != null ? String(obj.rentFreeFrom) : undefined,
      rentFreeTo: obj.rentFreeTo != null ? String(obj.rentFreeTo) : undefined,
      noticeMonths: obj.noticeMonths != null ? String(obj.noticeMonths) : undefined,
      rentInLieuMonths: obj.rentInLieuMonths != null ? String(obj.rentInLieuMonths) : undefined,
      noticeNotBeforeMonths: obj.noticeNotBeforeMonths != null ? String(obj.noticeNotBeforeMonths) : undefined,
      feeResponsibilities: parseFeeResponsibilities(obj.feeResponsibilities),
    };
  } catch {
    return {};
  }
}

function parseFeeResponsibilities(raw: unknown): Partial<FeeResponsibilities> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<FeeResponsibilities> = {};
  for (const row of FEE_ROWS) {
    const v = (raw as Record<string, unknown>)[row.key];
    if (v === 'landlord' || v === 'tenant' || v === 'included') out[row.key] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Schedule2 data to JSON */
export function toSchedule2Json(data: Schedule2Data): string {
  const obj: Record<string, unknown> = {};
  if (data.rentReceived1 != null && data.rentReceived1 !== '') obj.rentReceived1 = parseFloat(data.rentReceived1);
  if (data.rentReceived1CheckNo?.trim()) obj.rentReceived1CheckNo = data.rentReceived1CheckNo.trim();
  if (data.rentReceived2 != null && data.rentReceived2 !== '') obj.rentReceived2 = parseFloat(data.rentReceived2);
  if (data.rentReceived2CheckNo?.trim()) obj.rentReceived2CheckNo = data.rentReceived2CheckNo.trim();
  if (data.keysCount != null && data.keysCount !== '') obj.keysCount = parseInt(data.keysCount, 10);
  if (data.keyCardsCount != null && data.keyCardsCount !== '') obj.keyCardsCount = parseInt(data.keyCardsCount, 10);
  if (data.carParkIncluded) {
    obj.carParkIncluded = true;
    if (data.carParkDetails?.trim()) obj.carParkDetails = data.carParkDetails.trim();
  }
  if (data.rentFreeFrom?.trim()) obj.rentFreeFrom = data.rentFreeFrom.trim();
  if (data.rentFreeTo?.trim()) obj.rentFreeTo = data.rentFreeTo.trim();
  if (data.noticeMonths != null && data.noticeMonths !== '') obj.noticeMonths = parseInt(data.noticeMonths, 10);
  if (data.rentInLieuMonths != null && data.rentInLieuMonths !== '') obj.rentInLieuMonths = parseInt(data.rentInLieuMonths, 10);
  if (data.noticeNotBeforeMonths != null && data.noticeNotBeforeMonths !== '') obj.noticeNotBeforeMonths = parseInt(data.noticeNotBeforeMonths, 10);
  if (data.feeResponsibilities && Object.keys(data.feeResponsibilities).length > 0) {
    obj.feeResponsibilities = { ...DEFAULT_FEE_RESPONSIBILITIES, ...data.feeResponsibilities };
  }
  if (Object.keys(obj).length === 0) return '';
  return JSON.stringify(obj);
}
