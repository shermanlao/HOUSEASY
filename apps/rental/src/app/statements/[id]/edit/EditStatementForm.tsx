'use client';

import { useState, useEffect } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { withBasePath } from '@/lib/base-path';

type Property = {
  id: string;
  rooms: { id: string; name: string; tenant?: { id: string; nameChinese: string; nameEnglish: string } | null }[];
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

type Statement = {
  id: string;
  roomId: string;
  tenantId: string;
  leaseId?: string | null;
  monthlyRent: number;
  periodStart: string;
  periodEnd: string;
  paymentDate?: string | null;
  billings: {
    id: string;
    title: string;
    lastReading: number;
    thisReading: number;
    unitRate: number;
    issueDate: string;
    placement: number;
  }[];
  rentings: {
    id: string;
    lastPaymentDate: string;
    openingBalance: number;
    paymentReceived: number;
    placement: number;
  }[];
};

export function EditStatementForm({
  statementId,
  property,
  initialStatement,
  leases = [],
}: {
  statementId: string;
  property: Property;
  initialStatement: Statement;
  leases?: LeaseOption[];
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [roomId, setRoomId] = useState(initialStatement.roomId);
  const [leaseId, setLeaseId] = useState(initialStatement.leaseId ?? '');
  const [monthlyRent, setMonthlyRent] = useState(initialStatement.monthlyRent);
  const [billings, setBillings] = useState(
    initialStatement.billings.length > 0
      ? initialStatement.billings.map((b) => ({
          title: b.title,
          lastReading: b.lastReading,
          thisReading: b.thisReading,
          unitRate: b.unitRate,
          issueDate: (b.issueDate || initialStatement.periodEnd).toString().split('T')[0],
        }))
      : [
          { title: '電費', lastReading: 0, thisReading: 0, unitRate: 1.8, issueDate: '' },
          { title: '水費', lastReading: 0, thisReading: 0, unitRate: 16, issueDate: '' },
        ]
  );
  const [paymentDate, setPaymentDate] = useState(
    initialStatement.paymentDate ? initialStatement.paymentDate.split('T')[0] : ''
  );
  const [rentings, setRentings] = useState(
    initialStatement.rentings.length > 0
      ? initialStatement.rentings.map((r) => ({
          lastPaymentDate: r.lastPaymentDate.split('T')[0],
          openingBalance: r.openingBalance,
          paymentReceived: r.paymentReceived,
        }))
      : [{ lastPaymentDate: '', openingBalance: 0, paymentReceived: 0 }]
  );

  const roomLeases = leases.filter((l) => l.roomId === roomId);
  const displayLeaseId =
    leaseId && roomLeases.some((l) => l.id === leaseId) ? leaseId : roomLeases[0]?.id ?? '';

  // Re-init when initialStatement changes (e.g. after navigation)
  useEffect(() => {
    setRoomId(initialStatement.roomId);
    setLeaseId(initialStatement.leaseId ?? '');
    setMonthlyRent(initialStatement.monthlyRent);
    setPaymentDate(
      initialStatement.paymentDate ? initialStatement.paymentDate.split('T')[0] : ''
    );
    setBillings(
      initialStatement.billings.length > 0
        ? initialStatement.billings.map((b) => ({
            title: b.title,
            lastReading: b.lastReading,
            thisReading: b.thisReading,
            unitRate: b.unitRate,
            issueDate: (b.issueDate || initialStatement.periodEnd).toString().split('T')[0],
          }))
        : [
            { title: '電費', lastReading: 0, thisReading: 0, unitRate: 1.8, issueDate: '' },
            { title: '水費', lastReading: 0, thisReading: 0, unitRate: 16, issueDate: '' },
          ]
    );
    setRentings(
      initialStatement.rentings.length > 0
        ? initialStatement.rentings.map((r) => ({
            lastPaymentDate: r.lastPaymentDate.split('T')[0],
            openingBalance: r.openingBalance,
            paymentReceived: r.paymentReceived,
          }))
        : [{ lastPaymentDate: '', openingBalance: 0, paymentReceived: 0 }]
    );
  }, [initialStatement]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const roomIdVal = (form.querySelector('[name="roomId"]') as HTMLSelectElement)?.value;
    const tenantId = (form.querySelector('[name="tenantId"]') as HTMLSelectElement)?.value;
    const leaseIdVal = (form.querySelector('[name="leaseId"]') as HTMLSelectElement)?.value || undefined;
    const periodStart = (form.querySelector('[name="periodStart"]') as HTMLInputElement)?.value;
    const periodEnd = (form.querySelector('[name="periodEnd"]') as HTMLInputElement)?.value;
    const paymentDateVal = (form.querySelector('[name="paymentDate"]') as HTMLInputElement)?.value;
    const monthlyRentVal = parseFloat((form.querySelector('[name="monthlyRent"]') as HTMLInputElement)?.value || '0');

    const hasRooms = (property.rooms?.length ?? 0) > 0;
    const roomLeasesForSubmit = leases.filter((l) => l.roomId === roomIdVal);
    const effectiveLeaseId =
      leaseIdVal ||
      (roomLeasesForSubmit.length === 1 ? roomLeasesForSubmit[0].id : displayLeaseId || '');
    if ((hasRooms && !roomIdVal) || !tenantId || !periodStart || !periodEnd) {
      setError('請填寫所有必填欄位');
      return;
    }
    if (!effectiveLeaseId) {
      setError('請先建立租約，才可儲存租單');
      return;
    }

    const billingsData = billings.map((b, i) => {
      const qty = b.thisReading - b.lastReading;
      return {
        issueDate: b.issueDate || periodEnd,
        title: b.title,
        qty: qty >= 0 ? qty : 0,
        unitRate: b.unitRate,
        lastReading: b.lastReading,
        thisReading: b.thisReading,
        placement: i + 1,
      };
    });

    const rentingsData = rentings
      .filter((r) => r.lastPaymentDate)
      .map((r, i) => ({
        lastPaymentDate: r.lastPaymentDate,
        openingBalance: r.openingBalance,
        paymentReceived: r.paymentReceived,
        placement: i + 1,
      }));

    const res = await fetch(withBasePath(`/api/statements/${statementId}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: roomIdVal || property.rooms?.[0]?.id,
        tenantId,
        leaseId: effectiveLeaseId,
        monthlyRent: monthlyRentVal,
        periodStart,
        periodEnd,
        paymentDate: paymentDateVal || null,
        billings: billingsData,
        rentings: rentingsData,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '更新失敗');
      return;
    }
    router.push(`/statements/${statementId}`);
    router.refresh();
  }

  const periodStartStr = initialStatement.periodStart.split('T')[0];
  const periodEndStr = initialStatement.periodEnd.split('T')[0];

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
              const forRoom = leases.filter((l) => l.roomId === newRoomId);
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
            此房間尚無租約，請先至 <a href="/leases/new">租約</a> 頁面新增。
          </p>
        )}
      </div>
      <div className="form-group">
        <label>租客 *</label>
        <select name="tenantId" required defaultValue={initialStatement.tenantId}>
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
          <input name="periodStart" type="date" required defaultValue={periodStartStr} />
        </div>
        <div className="form-group">
          <label>結束日期 *</label>
          <input name="periodEnd" type="date" required defaultValue={periodEndStr} />
        </div>
      </div>

      <div className="form-group" style={{ maxWidth: '200px', marginTop: '1rem' }}>
        <label>本月租金 Monthly Rent (HK$) *</label>
        <input
          name="monthlyRent"
          type="number"
          step="0.01"
          min="0"
          value={monthlyRent}
          onChange={(e) => setMonthlyRent(parseFloat(e.target.value) || 0)}
          required
        />
      </div>

      <h3 style={{ margin: '1.5rem 0 0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        收費項目
        <button
          type="button"
          onClick={() =>
            setBillings((prev) => [
              ...prev,
              { title: '', lastReading: 0, thisReading: 0, unitRate: 0, issueDate: '' },
            ])
          }
          className="btn"
          style={{ fontSize: '0.875rem', padding: '0.25rem 0.5rem' }}
        >
          新增
        </button>
      </h3>
      {billings.map((b, i) => (
        <div
          key={i}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '0.5rem',
            alignItems: 'end',
            marginBottom: '0.5rem',
          }}
        >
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
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>&nbsp;</label>
            <button
              type="button"
              onClick={() => {
                if (billings.length <= 1) return;
                if (!confirm(`確定要刪除此收費項目「${billings[i].title || '未命名'}」嗎？`)) return;
                setBillings((prev) => prev.filter((_, idx) => idx !== i));
              }}
              disabled={billings.length <= 1}
              className="btn"
              style={{
                fontSize: '0.875rem',
                padding: '0.25rem 0.5rem',
                background: 'var(--error, #dc2626)',
                color: 'white',
                border: 'none',
              }}
            >
              刪除
            </button>
          </div>
        </div>
      ))}

      <h3 style={{ margin: '1rem 0 0.5rem' }}>繳款記錄</h3>
      <div className="form-group" style={{ maxWidth: '200px' }}>
        <label>繳款日期</label>
        <input
          name="paymentDate"
          type="date"
          value={paymentDate}
          onChange={(e) => setPaymentDate(e.target.value)}
        />
        <span style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'block', marginTop: '0.25rem' }}>
          記錄此租單的繳款日期
        </span>
      </div>

      <h3 style={{ margin: '1rem 0 0.5rem' }}>上次繳款（選填）</h3>
      {rentings.map((r, i) => (
        <div
          key={i}
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '0.5rem' }}
        >
          <div className="form-group">
            <label>繳款日期</label>
            <input
              type="date"
              value={r.lastPaymentDate}
              onChange={(e) => {
                const next = [...rentings];
                next[i].lastPaymentDate = e.target.value;
                setRentings(next);
              }}
            />
          </div>
          <div className="form-group">
            <label>應繳金額</label>
            <input
              type="number"
              step="0.01"
              value={r.openingBalance || ''}
              onChange={(e) => {
                const next = [...rentings];
                next[i].openingBalance = parseFloat(e.target.value) || 0;
                setRentings(next);
              }}
            />
          </div>
          <div className="form-group">
            <label>實收金額</label>
            <input
              type="number"
              step="0.01"
              value={r.paymentReceived || ''}
              onChange={(e) => {
                const next = [...rentings];
                next[i].paymentReceived = parseFloat(e.target.value) || 0;
                setRentings(next);
              }}
            />
          </div>
        </div>
      ))}

      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
        <button type="submit" className="btn btn-primary">
          儲存
        </button>
        <Link href={`/statements/${statementId}`} className="btn">
          取消
        </Link>
      </div>
    </form>
  );
}
