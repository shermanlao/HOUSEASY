'use client';

import { useState, useEffect, useCallback } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';
import {
  ReadingField,
  EquipmentField,
  LandlordField,
  ExtraDataField,
  Schedule2Field,
  LeaseComplianceField,
  parseReadingJson,
  parseEquipmentJson,
  parseLandlordJson,
  parseExtraDataJson,
  toReadingJson,
  toEquipmentJson,
  toLandlordJson,
  toExtraDataJson,
  toSchedule2Json,
} from '@/components/LeaseJsonFields';
import type {
  ReadingRecord,
  EquipmentRecord,
  KeyValueRecord,
  Schedule2Data,
  StampDutyStatus,
  Cr109Status,
} from '@/components/LeaseJsonFields';
import { useLandlordAutofill, profileToFormState } from '@/components/useLandlordAutofill';
import type { LandlordProfile } from '@/lib/landlord-profile';

type Property = {
  id: string;
  name: string;
  rooms: {
    id: string;
    name: string;
    monthlyRent: number;
    tenant: { id: string; nameChinese: string; nameEnglish: string } | null;
  }[];
};

type Tenant = {
  id: string;
  nameChinese: string;
  nameEnglish: string;
  roomId: string | null;
};

export function AddLeaseForm({
  properties,
  tenants,
  landlordUser,
  initialPropertyId,
  initialRoomId,
}: {
  properties: Property[];
  tenants: Tenant[];
  landlordUser?: LandlordProfile;
  initialPropertyId?: string;
  initialRoomId?: string;
}) {
  const router = useRouter();

  const [error, setError] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState(initialPropertyId ?? '');
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId ?? '');
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [signDate, setSignDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [duration, setDuration] = useState('');
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [remarks, setRemarks] = useState('');
  const [readingRecords, setReadingRecords] = useState<ReadingRecord[]>([]);
  const [equipmentRecords, setEquipmentRecords] = useState<EquipmentRecord[]>([]);
  const [landlordData, setLandlordData] = useState<{
    nameChinese: string;
    nameEnglish: string;
    address?: string;
    hkid?: string;
    phone?: string;
  }>(() => profileToFormState(landlordUser ?? { nameChinese: '', nameEnglish: '', address: '', hkid: '', phone: '' }));
  const [extraDataRecords, setExtraDataRecords] = useState<KeyValueRecord[]>([]);
  const [schedule2Data, setSchedule2Data] = useState<Schedule2Data>({});
  const [rentDueDay, setRentDueDay] = useState('');
  const [stampDutyStatus, setStampDutyStatus] = useState<StampDutyStatus>('');
  const [cr109Status, setCr109Status] = useState<Cr109Status>('');

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);
  const roomsToShow = selectedProperty?.rooms ?? [];

  const applyLandlordFromOwner = useCallback((data: typeof landlordData) => {
    setLandlordData(data);
  }, []);
  useLandlordAutofill(selectedPropertyId, Boolean(selectedPropertyId), applyLandlordFromOwner);

  useEffect(() => {
    if (initialPropertyId && properties.some((p) => p.id === initialPropertyId)) {
      setSelectedPropertyId(initialPropertyId);
    }
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
    }
  }, [initialPropertyId, initialRoomId, properties]);

  useEffect(() => {
    if (selectedRoomId) {
      const room = roomsToShow.find((r) => r.id === selectedRoomId);
      if (room) {
        if (room.tenant) setSelectedTenantId(room.tenant.id);
        else setSelectedTenantId('');
        if (room.monthlyRent > 0) setRent(String(room.monthlyRent));
      } else {
        setSelectedTenantId('');
      }
    } else {
      setSelectedTenantId('');
    }
  }, [selectedRoomId, roomsToShow]);

  function handleClear(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    setSelectedPropertyId('');
    setSelectedRoomId('');
    setSelectedTenantId('');
    setIssueDate('');
    setSignDate('');
    setStartDate('');
    setEndDate('');
    setDuration('');
    setRent('');
    setDeposit('');
    setRemarks('');
    setReadingRecords([]);
    setEquipmentRecords([]);
    setLandlordData(
      profileToFormState(landlordUser ?? { nameChinese: '', nameEnglish: '', address: '', hkid: '', phone: '' })
    );
    setExtraDataRecords([]);
    setSchedule2Data({});
    setRentDueDay('');
    setStampDutyStatus('');
    setCr109Status('');
    setError('');
  }

  async function submitLease(form: HTMLFormElement, openPrintAfterSave: boolean) {
    setError('');
    const tenantId = (form.querySelector('[name="tenantId"]') as HTMLSelectElement)?.value;
    const roomId = (form.querySelector('[name="roomId"]') as HTMLSelectElement)?.value;

    if (!tenantId || !roomId) {
      setError('請填寫租客及房間');
      return;
    }

    const formData = new FormData(form);
    const readingJson = toReadingJson(readingRecords);
    const equipmentJson = toEquipmentJson(equipmentRecords);
    const landlordJson = toLandlordJson(landlordData);
    const tenantJson = toExtraDataJson(extraDataRecords);
    const schedule2Json = toSchedule2Json(schedule2Data);
    if (readingJson) formData.set('reading', readingJson);
    if (equipmentJson) formData.set('equipment', equipmentJson);
    if (landlordJson) formData.set('landlord', landlordJson);
    if (tenantJson) formData.set('tenantJson', tenantJson);
    if (schedule2Json) formData.set('schedule2', schedule2Json);

    const res = await fetch(withBasePath('/api/leases'), {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '發生錯誤');
      return;
    }
    const leaseId = data.id as string | undefined;
    if (openPrintAfterSave && leaseId) {
      window.open(withBasePath(`/leases/${leaseId}/print`), '_blank', 'noopener');
    }
    router.push('/leases');
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await submitLease(e.currentTarget, false);
  }

  return (
    <form className="lease-form" onSubmit={handleSubmit}>
      {error && <ErrorMessage message={error} />}
      <div className="form-group">
        <label>物業 *</label>
        <select
          name="propertyId"
          required
          value={selectedPropertyId}
          onChange={(e) => {
            setSelectedPropertyId(e.target.value);
            setSelectedRoomId('');
            setSelectedTenantId('');
          }}
        >
          <option value="">請選擇物業</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label>房間 *</label>
        <select
          name="roomId"
          required
          value={selectedRoomId}
          onChange={(e) => setSelectedRoomId(e.target.value)}
          key={selectedPropertyId}
        >
          <option value="">
            {!selectedPropertyId
              ? '請先選擇物業'
              : roomsToShow.length === 0
                ? '此物業尚無房間'
                : '請選擇房間'}
          </option>
          {roomsToShow.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.tenant ? ` (${r.tenant.nameChinese})` : ' (空)'}
            </option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label>租客 *</label>
        <select
          name="tenantId"
          required
          value={selectedTenantId}
          onChange={(e) => setSelectedTenantId(e.target.value)}
        >
          <option value="">請選擇租客</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nameChinese} / {t.nameEnglish}
              {t.roomId ? ` (${t.roomId === selectedRoomId ? '現租' : '其他房間'})` : ''}
            </option>
          ))}
        </select>
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
          可選：若房間已有租客，會自動帶入
        </p>
      </div>
      <div className="lease-form-grid">
        <div className="form-group">
          <label>發出日期</label>
          <input name="issueDate" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label>簽署日期</label>
          <input name="signDate" type="date" value={signDate} onChange={(e) => setSignDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label>起租日</label>
          <input name="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label>到期日</label>
          <input name="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="form-group">
          <label>租期</label>
          <input name="duration" type="text" placeholder="例如 12 months" value={duration} onChange={(e) => setDuration(e.target.value)} />
        </div>
        <div className="form-group">
          <label>租金 (HK$)</label>
          <input name="rent" type="number" step="0.01" min="0" placeholder="0" value={rent} onChange={(e) => setRent(e.target.value)} />
        </div>
        <div className="form-group">
          <label>每月繳租日（條款 1）</label>
          <input
            name="rentDueDay"
            type="number"
            min={1}
            max={31}
            value={rentDueDay}
            onChange={(e) => setRentDueDay(e.target.value)}
            style={{ width: '5rem' }}
          />
          <span style={{ marginLeft: '0.5rem', color: 'var(--muted)', fontSize: '0.875rem' }}>號或以前（可留空）</span>
        </div>
        <div className="form-group">
          <label>按金 (HK$)</label>
          <input name="deposit" type="number" step="0.01" min="0" placeholder="0" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </div>
      </div>
      <div className="form-group">
        <label>備註</label>
        <textarea name="remarks" rows={2} placeholder="可選" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </div>

      <ReadingField records={readingRecords} onChange={setReadingRecords} />
      <EquipmentField records={equipmentRecords} onChange={setEquipmentRecords} />
      <LandlordField
        nameChinese={landlordData.nameChinese}
        nameEnglish={landlordData.nameEnglish}
        address={landlordData.address}
        hkid={landlordData.hkid}
        phone={landlordData.phone}
        onChange={setLandlordData}
      />
      <ExtraDataField records={extraDataRecords} onChange={setExtraDataRecords} />
      <Schedule2Field data={schedule2Data} onChange={setSchedule2Data} />
      <LeaseComplianceField
        stampDutyStatus={stampDutyStatus}
        cr109Status={cr109Status}
        signDate={signDate}
        onChange={({ stampDutyStatus: s, cr109Status: c }) => {
          setStampDutyStatus(s);
          setCr109Status(c);
        }}
      />

      <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>
        日期、租金、按金等欄位可留空；儲存後列印租約，可手寫填寫空白位置。
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
        <button type="submit" className="btn btn-primary">
          新增租約
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={(ev) => {
            ev.preventDefault();
            const form = (ev.currentTarget as HTMLButtonElement).form;
            if (form) void submitLease(form, true);
          }}
        >
          儲存並列印
        </button>
        <button type="button" className="btn" onClick={handleClear}>
          清空
        </button>
      </div>
    </form>
  );
}
