import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getStatement } from '@/actions/statement';
import { GenerateNextMonthButton } from './GenerateNextMonthButton';

function num(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'object' && n !== null && 'toString' in n) return parseFloat((n as { toString: () => string }).toString()) || 0;
  return 0;
}

export default async function StatementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const stmt = await getStatement(id);
  if (!stmt) notFound();

  const monthlyRent = stmt.monthlyRent != null ? num(stmt.monthlyRent) : num(stmt.room.monthlyRent);
  const billingTotal = stmt.billings.reduce((sum, b) => sum + num(b.qty) * num(b.unitRate), 0);
  const rentingBalance = stmt.rentings.reduce((sum, r) => sum + (num(r.paymentReceived) - num(r.openingBalance)), 0);
  const totalDue = monthlyRent + billingTotal - rentingBalance;

  return (
    <PageLayout
      session={session}
      breadcrumb={
        <>
          <Link href="/statements">← 返回租單列表</Link>
          {' · '}
          <Link href={`/properties/${stmt.room.propertyId}/statements`}>此物業租單</Link>
        </>
      }
    >
      <h1 style={{ marginTop: '1rem' }}>租單詳情</h1>
      <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>編號 {stmt.documentNo}</p>

      <div className="card" style={{ marginTop: '1rem' }}>
        <p><strong>物業：</strong>{stmt.room.property.addressChinese}</p>
        <p><strong>租客：</strong>{stmt.tenant.nameChinese} {stmt.tenant.nameEnglish} {stmt.tenant.phone}</p>
        {stmt.lease && (
          <p><strong>租約：</strong>
            {stmt.lease.startDate ? new Date(stmt.lease.startDate).toLocaleDateString('zh-Hant') : '—'} 至{' '}
            {stmt.lease.endDate ? new Date(stmt.lease.endDate).toLocaleDateString('zh-Hant') : '—'}
            {stmt.lease.duration ? `（${stmt.lease.duration}）` : ''}
          </p>
        )}
        <p><strong>期數：</strong>
          {new Date(stmt.periodStart).toLocaleDateString('zh-Hant')} 至 {new Date(stmt.periodEnd).toLocaleDateString('zh-Hant')}
        </p>
        {stmt.paymentDate && (
          <p><strong>繳款日期：</strong>{new Date(stmt.paymentDate).toLocaleDateString('zh-Hant')}</p>
        )}

        <h3 style={{ marginTop: '1.5rem' }}>收費項目</h3>
        <table className="table table-mobile-cards">
          <thead>
            <tr>
              <th>項目</th>
              <th>上月度數</th>
              <th>今月度數</th>
              <th>用量</th>
              <th>單價</th>
              <th>小計</th>
            </tr>
          </thead>
          <tbody>
            {stmt.billings.map((b) => (
              <tr key={b.id}>
                <td data-label="項目">{b.title}</td>
                <td data-label="上月度數">{num(b.lastReading)}</td>
                <td data-label="今月度數">{num(b.thisReading)}</td>
                <td data-label="用量">{num(b.qty)}</td>
                <td data-label="單價">${num(b.unitRate)}</td>
                <td data-label="小計">${(num(b.qty) * num(b.unitRate)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{ marginTop: '0.5rem' }}><strong>月租：</strong>${monthlyRent.toLocaleString()}</p>

        {stmt.rentings.length > 0 && (
          <>
            <h3 style={{ marginTop: '1rem' }}>上次繳款</h3>
            <table className="table table-mobile-cards">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>應繳</th>
                  <th>實收</th>
                  <th>結餘</th>
                </tr>
              </thead>
              <tbody>
                {stmt.rentings.map((r) => (
                  <tr key={r.id}>
                    <td data-label="日期">{new Date(r.lastPaymentDate).toLocaleDateString('zh-Hant')}</td>
                    <td data-label="應繳">${num(r.openingBalance).toFixed(2)}</td>
                    <td data-label="實收">${num(r.paymentReceived).toFixed(2)}</td>
                    <td data-label="結餘">${(num(r.paymentReceived) - num(r.openingBalance)).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <p style={{ marginTop: '1rem', fontWeight: 600 }}>合計需繳：${totalDue.toFixed(2)}</p>
      </div>

      <div style={{ marginTop: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
        <GenerateNextMonthButton
          propertyId={stmt.room.propertyId}
          roomId={stmt.roomId}
          statementId={id}
        />
        <Link href={`/statements/${id}/edit`} className="btn btn-secondary">
          編輯租單
        </Link>
        <Link href={`/statements/${id}/print`} className="btn btn-primary" target="_blank">
          列印租單
        </Link>
        <Link href={`/statements/${id}/receipts`} className="btn btn-secondary">
          收據
        </Link>
      </div>
    </PageLayout>
  );
}
