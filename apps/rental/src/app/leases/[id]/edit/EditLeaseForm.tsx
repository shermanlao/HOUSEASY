'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { ErrorMessage } from '@/components/ErrorMessage';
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
  parseSchedule2Json,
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
import { useLandlordAutofill, type LeaseLandlordFormState } from '@/components/useLandlordAutofill';
import { LeaseDocumentsSection } from '@/components/LeaseDocumentsSection';

type Property = {
  id: string;
  name: string;
  rooms: {
    id: string;
    name: string;
    tenant: { id: string; nameChinese: string; nameEnglish: string } | null;
  }[];
};

type Tenant = {
  id: string;
  nameChinese: string;
  nameEnglish: string;
  roomId: string | null;
};

type LeaseForForm = {
  id: string;
  tenantId: string;
  roomId: string;
  issueDate: string;
  signDate: string;
  startDate: string;
  endDate: string;
  duration: string;
  rent: string;
  deposit: string;
  remarks: string;
  reading: string;
  equipment: string;
  landlord: string;
  tenantJson: string;
  schedule2: string;
  rentDueDay: string;
  stampDutyStatus: StampDutyStatus;
  cr109Status: Cr109Status;
};

export function EditLeaseForm({
  lease,
  properties,
  tenants,
}: {
  lease: LeaseForForm;
  properties: Property[];
  tenants: Tenant[];
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const initialPropertyIdRef = useRef(
    properties.find((p) => p.rooms.some((r) => r.id === lease.roomId))?.id ?? ''
  );
  const [landlordAutofillOnPropertyChange, setLandlordAutofillOnPropertyChange] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState(() => initialPropertyIdRef.current);
  const [selectedRoomId, setSelectedRoomId] = useState(lease.roomId);
  const [selectedTenantId, setSelectedTenantId] = useState(lease.tenantId);
  const [issueDate, setIssueDate] = useState(lease.issueDate);
  const [signDate, setSignDate] = useState(lease.signDate);
  const [startDate, setStartDate] = useState(lease.startDate);
  const [endDate, setEndDate] = useState(lease.endDate);
  const [duration, setDuration] = useState(lease.duration);
  const [rent, setRent] = useState(lease.rent);
  const [deposit, setDeposit] = useState(lease.deposit);
  const [remarks, setRemarks] = useState(lease.remarks);
  const [readingRecords, setReadingRecords] = useState<ReadingRecord[]>(() => parseReadingJson(lease.reading));
  const [equipmentRecords, setEquipmentRecords] = useState<EquipmentRecord[]>(() => parseEquipmentJson(lease.equipment));
  const [landlordData, setLandlordData] = useState(() => parseLandlordJson(lease.landlord));
  const [extraDataRecords, setExtraDataRecords] = useState<KeyValueRecord[]>(() => parseExtraDataJson(lease.tenantJson));
  const [schedule2Data, setSchedule2Data] = useState<Schedule2Data>(() => parseSchedule2Json(lease.schedule2));
  const [rentDueDay, setRentDueDay] = useState(lease.rentDueDay);
  const [stampDutyStatus, setStampDutyStatus] = useState<StampDutyStatus>(lease.stampDutyStatus);
  const [cr109Status, setCr109Status] = useState<Cr109Status>(lease.cr109Status);

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);
  const roomsToShow = selectedProperty?.rooms ?? [];

  const applyLandlordFromOwner = useCallback((data: LeaseLandlordFormState) => {
    setLandlordData(data);
  }, []);
  useLandlordAutofill(
    selectedPropertyId,
    landlordAutofillOnPropertyChange && Boolean(selectedPropertyId),
    applyLandlordFromOwner
  );

  useEffect(() => {
    if (selectedRoomId) {
      const roomTenant = roomsToShow.find((r) => r.id === selectedRoomId)?.tenant;
      if (roomTenant) {
        setSelectedTenantId(roomTenant.id);
      }
    }
  }, [selectedRoomId, roomsToShow]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set('id', lease.id);
    formData.set('tenantId', selectedTenantId);
    formData.set('roomId', selectedRoomId);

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

    const res = await fetch(withBasePath(`/api/leases/${lease.id}`), {
      method: 'PATCH',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '更新失敗');
      return;
    }
    router.push('/leases');
    router.refresh();
  }

  return (
    <form className="lease-form" onSubmit={handleSubmit}>
      {error && <ErrorMessage message={error} />}
      <input type="hidden" name="id" value={lease.id} />
      <div className="form-group">
        <label>物業 *</label>
        <select
          name="propertyId"
          required
          value={selectedPropertyId}
          onChange={(e) => {
            const v = e.target.value;
            setSelectedPropertyId(v);
            setSelectedRoomId('');
            setSelectedTenantId('');
            if (v && v !== initialPropertyIdRef.current) {
              setLandlordAutofillOnPropertyChange(true);
            }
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
          <span style={{ marginLeft: '0.5rem', color: 'var(--muted)', fontSize: '0.875rem' }}>號或以前</span>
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
      <Schedule2Field data={schedule2Data} onChange={setSchedule2Data} leaseId={lease.id} />
      <LeaseComplianceField
        stampDutyStatus={stampDutyStatus}
        cr109Status={cr109Status}
        signDate={signDate}
        onChange={({ stampDutyStatus: s, cr109Status: c }) => {
          setStampDutyStatus(s);
          setCr109Status(c);
        }}
      />

      <LeaseDocumentsSection leaseId={lease.id} />

      <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>
        日期、租金、按金等欄位可留空；列印租約後可手寫填寫空白位置。
      </p>
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
        <button type="submit" className="btn btn-primary">
          儲存
        </button>
        <Link href="/leases" className="btn">
          取消
        </Link>
      </div>
    </form>
  );
}
