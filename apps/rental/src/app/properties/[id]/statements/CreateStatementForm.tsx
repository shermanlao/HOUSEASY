'use client';

import { useState, useEffect } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';

type Property = {
  id: string;
  rooms: { id: string; name: string; tenant?: { id: string; nameChinese: string; nameEnglish: string } | null }[];
};

type InitialDuplicateData = {
  roomId: string;
  tenantId: string;
  leaseId?: string | null;
  periodStart: string;
  periodEnd: string;
  billings: { title: string; lastReading: number; thisReading: number; unitRate: number; issueDate: string }[];
  rentings: { lastPaymentDate: string; openingBalance: number; paymentReceived: number }[];
};

type LeaseOption = {
  id: string;
  roomId: string;
  startDate: string | null;
  endDate: string | null;
  duration: string | null;
  rent: number | null;
  tenantName: string;
};

export function CreateStatementForm({
  property,
  initialRoomId,
  initialLeaseId,
  leases,
  initialDuplicateData,
}: {
  property: Property;
  initialRoomId?: string;
  initialLeaseId?: string;
  leases?: LeaseOption[];
  initialDuplicateData?: InitialDuplicateData;
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [roomId, setRoomId] = useState(initialDuplicateData?.roomId ?? initialRoomId ?? '');
  const [tenantId, setTenantId] = useState(initialDuplicateData?.tenantId ?? '');
  const [leaseId, setLeaseId] = useState(
    initialDuplicateData?.leaseId ?? initialLeaseId ?? ''
  );
  const [periodStart, setPeriodStart] = useState(initialDuplicateData?.periodStart ?? '');
  const [periodEnd, setPeriodEnd] = useState(initialDuplicateData?.periodEnd ?? '');
  const [billings, setBillings] = useState(
    initialDuplicateData?.billings?.length
      ? initialDuplicateData.billings.map((b) => ({
          title: b.title,
          lastReading: b.lastReading,
          thisReading: b.thisReading,
          unitRate: b.unitRate,
          issueDate: b.issueDate,
        }))
      : [
          { title: '電費', qty: 0, unitRate: 1.8, lastReading: 0, thisReading: 0, issueDate: '' },
          { title: '水費', qty: 0, unitRate: 16, lastReading: 0, thisReading: 0, issueDate: '' },
        ]
  );
  const [renting, setRenting] = useState(
    initialDuplicateData?.rentings?.[0]
      ? {
          lastPaymentDate: initialDuplicateData.rentings[0].lastPaymentDate,
          openingBalance: initialDuplicateData.rentings[0].openingBalance,
          paymentReceived: initialDuplicateData.rentings[0].paymentReceived,
        }
      : { lastPaymentDate: '', openingBalance: 0, paymentReceived: 0 }
  );

  useEffect(() => {
    if (initialDuplicateData) return;
    if (initialRoomId && property.rooms?.some((r) => r.id === initialRoomId)) {
      setRoomId(initialRoomId);
      const room = property.rooms?.find((r) => r.id === initialRoomId);
      if (room?.tenant) setTenantId(room.tenant.id);
    } else if (property.rooms?.length === 1 && !initialRoomId) {
      setRoomId(property.rooms[0].id);
      if (property.rooms[0].tenant) setTenantId(property.rooms[0].tenant.id);
    }
  }, [property.rooms, initialRoomId, initialDuplicateData]);

  useEffect(() => {
    if (initialDuplicateData) return;
    if (initialLeaseId && leases?.some((l) => l.id === initialLeaseId)) {
      setLeaseId(initialLeaseId);
    }
  }, [initialLeaseId, initialDuplicateData, leases]);

  const roomLeases = (leases ?? []).filter((l) => l.roomId === roomId);
  const displayLeaseId =
    leaseId && roomLeases.some((l) => l.id === leaseId) ? leaseId : roomLeases[0]?.id ?? '';

  useEffect(() => {
    if (initialDuplicateData) return;
    const today = new Date();
    const endDate = today.toISOString().split('T')[0];
    const startDate = new Date(today);
    startDate.setMonth(startDate.getMonth() - 1);
    startDate.setDate(startDate.getDate() - 1);
    setPeriodEnd(endDate);
    setPeriodStart(startDate.toISOString().split('T')[0]);
  }, [initialDuplicateData]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const saveAndPrint = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('data-action') === 'save-and-print';
    const form = e.currentTarget;
    const roomIdVal = (form.querySelector('[name="roomId"]') as HTMLSelectElement)?.value;
    const tenantIdVal = (form.querySelector('[name="tenantId"]') as HTMLSelectElement)?.value;
    const leaseIdVal = (form.querySelector('[name="leaseId"]') as HTMLSelectElement)?.value || undefined;
    const periodStartVal = periodStart || (form.querySelector('[name="periodStart"]') as HTMLInputElement)?.value;
    const periodEndVal = periodEnd || (form.querySelector('[name="periodEnd"]') as HTMLInputElement)?.value;

    const hasRooms = (property.rooms?.length ?? 0) > 0;
    const effectiveLeaseId =
      leaseIdVal ||
      (roomLeases.length === 1 ? roomLeases[0].id : displayLeaseId || '');
    if ((hasRooms && !roomIdVal) || !tenantIdVal || !periodStartVal || !periodEndVal) {
      setError('請填寫所有必填欄位');
      return;
    }
    if (!effectiveLeaseId) {
      setError('請先建立租約，才可新增租單');
      return;
    }

    const billingsData = billings.map((b, i) => {
      const qty = b.thisReading - b.lastReading;
      return {
        issueDate: b.issueDate || periodEndVal,
        title: b.title,
        qty: qty >= 0 ? qty : 0,
        unitRate: b.unitRate,
        lastReading: b.lastReading,
        thisReading: b.thisReading,
        placement: i + 1,
      };
    });

    const res = await fetch(withBasePath('/api/statements'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: roomIdVal || property.rooms?.[0]?.id,
        tenantId: tenantIdVal,
        leaseId: effectiveLeaseId,
        periodStart: periodStartVal,
        periodEnd: periodEndVal,
        billings: billingsData,
        rentings: renting.lastPaymentDate
          ? [{ ...renting, lastPaymentDate: renting.lastPaymentDate, placement: 1 }]
          : [],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '新增失敗');
      return;
    }
    if (saveAndPrint && data.id) {
      window.open(`/statements/${data.id}/print`, '_blank');
    }
    router.push(`/properties/${property.id}/statements`);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <ErrorMessage message={error} />}
      {(property.rooms?.length ?? 0) > 0 && (
        <div className="form-group">
          <label>房間 *</label>
          <select
            name="roomId"
            required
            value={roomId}
            onChange={(e) => {
              const newRoomId = e.target.value;
              setRoomId(newRoomId);
              const forRoom = (leases ?? []).filter((l) => l.roomId === newRoomId);
              setLeaseId(forRoom[0]?.id ?? '');
            }}
          >
            <option value="">請選擇</option>
            {property.rooms!.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="form-group">
        <label>租約 *</label>
        {roomId && roomLeases.length > 0 ? (
          <select
            name="leaseId"
            required
            value={displayLeaseId}
            onChange={(e) => setLeaseId(e.target.value)}
          >
            {roomLeases.map((l) => (
              <option key={l.id} value={l.id}>
                {l.tenantName}
                {l.startDate || l.endDate
                  ? ` (${l.startDate ?? '—'} 至 ${l.endDate ?? '—'}${l.duration ? ` ${l.duration}` : ''})`
                  : ''}
              </option>
            ))}
          </select>
        ) : (
          <p style={{ color: 'var(--muted)', fontSize: '0.875rem', margin: '0.25rem 0 0' }}>
            {roomId
              ? '此房間尚無租約。'
              : '請先選擇房間。'}
            {' '}
            <a href={roomId ? `/leases/new?propertyId=${property.id}&roomId=${roomId}` : '/leases/new'}>
              新增租約
            </a>
            {' '}後才可建立租單。
          </p>
        )}
      </div>
      <div className="form-group">
        <label>租客 *</label>
        <select
          name="tenantId"
          required
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
        >
          <option value="">請選擇</option>
          {(property.rooms ?? []).flatMap((r) => (r.tenant ? [r.tenant] : [])).map((t) => (
            <option key={t.id} value={t.id}>
              {t.nameChinese} {t.nameEnglish}
            </option>
          ))}
        </select>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
        <div className="form-group">
          <label>開始日期 *</label>
          <input
            name="periodStart"
            type="date"
            required
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>結束日期 *</label>
          <input
            name="periodEnd"
            type="date"
            required
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
          />
        </div>
      </div>

      <h3 style={{ margin: '1.5rem 0 0.5rem' }}>收費項目</h3>
      {billings.map((b, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.5rem', alignItems: 'end', marginBottom: '0.5rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>項目</label>
            <input
              value={b.title}
              onChange={(e) => {
                const next = [...billings];
                next[i].title = e.target.value;
                setBillings(next);
              }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>上月度數</label>
            <input
              type="number"
              step="0.01"
              value={b.lastReading || ''}
              onChange={(e) => {
                const next = [...billings];
                next[i].lastReading = parseFloat(e.target.value) || 0;
                setBillings(next);
              }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>今月度數</label>
            <input
              type="number"
              step="0.01"
              value={b.thisReading || ''}
              onChange={(e) => {
                const next = [...billings];
                next[i].thisReading = parseFloat(e.target.value) || 0;
                setBillings(next);
              }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>單價</label>
            <input
              type="number"
              step="0.01"
              value={b.unitRate || ''}
              onChange={(e) => {
                const next = [...billings];
                next[i].unitRate = parseFloat(e.target.value) || 0;
                setBillings(next);
              }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>日期</label>
            <input
              type="date"
              value={b.issueDate}
              onChange={(e) => {
                const next = [...billings];
                next[i].issueDate = e.target.value;
                setBillings(next);
              }}
            />
          </div>
        </div>
      ))}

      <h3 style={{ margin: '1rem 0 0.5rem' }}>上次繳款（選填）</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
        <div className="form-group">
          <label>繳款日期</label>
          <input
            type="date"
            value={renting.lastPaymentDate}
            onChange={(e) => setRenting({ ...renting, lastPaymentDate: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>應繳金額</label>
          <input
            type="number"
            step="0.01"
            value={renting.openingBalance || ''}
            onChange={(e) => setRenting({ ...renting, openingBalance: parseFloat(e.target.value) || 0 })}
          />
        </div>
        <div className="form-group">
          <label>實收金額</label>
          <input
            type="number"
            step="0.01"
            value={renting.paymentReceived || ''}
            onChange={(e) => setRenting({ ...renting, paymentReceived: parseFloat(e.target.value) || 0 })}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!roomId || roomLeases.length === 0}
        >
          {initialDuplicateData ? '儲存' : '新增租單'}
        </button>
        <button
          type="submit"
          className="btn btn-secondary"
          data-action="save-and-print"
          disabled={!roomId || roomLeases.length === 0}
        >
          儲存並列印租單
        </button>
      </div>
    </form>
  );
}
