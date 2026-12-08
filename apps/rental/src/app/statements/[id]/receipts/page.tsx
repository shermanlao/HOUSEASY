import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getStatement } from '@/actions/statement';
import { roundCurrency } from '@/lib/format';
import { AddReceiptForm } from './AddReceiptForm';
import { DeleteReceiptButton } from './DeleteReceiptButton';

function num(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'object' && n !== null && 'toString' in n) return parseFloat((n as { toString: () => string }).toString()) || 0;
  return 0;
}

export default async function ReceiptsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const stmt = await getStatement(id);
  if (!stmt) notFound();

  const canEdit = true;

  const monthlyRent = stmt.monthlyRent != null ? num(stmt.monthlyRent) : num(stmt.room.monthlyRent);
  const billingTotal = stmt.billings.reduce((sum, b) => sum + num(b.qty) * num(b.unitRate), 0);
  const rentingBalance = stmt.rentings.reduce((sum, r) => sum + (num(r.paymentReceived) - num(r.openingBalance)), 0);
  const totalDue = monthlyRent + billingTotal - rentingBalance;

  return (
    <PageLayout
      session={session}
      breadcrumb={<Link href={`/statements/${id}`}>← 返回租單</Link>}
    >
      <h1 style={{ marginTop: '1rem' }}>收據</h1>
      <p style={{ color: 'var(--muted)' }}>{stmt.tenant.nameChinese} - {new Date(stmt.periodStart).toLocaleDateString('zh-Hant')} 至 {new Date(stmt.periodEnd).toLocaleDateString('zh-Hant')}</p>

      {canEdit && (
        <div className="card" style={{ marginTop: '1.5rem' }}>
          <h2 style={{ marginBottom: '1rem' }}>新增收據</h2>
          <AddReceiptForm statementId={id} defaultAmountReceived={roundCurrency(totalDue)} />
        </div>
      )}

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ marginBottom: '1rem' }}>收據列表</h2>
        {stmt.receipts.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無收據</p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>編號</th>
                <th>繳款日期</th>
                <th>金額</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {stmt.receipts.map((r) => (
                <tr key={r.id}>
                  <td data-label="編號">{r.documentNo}</td>
                  <td data-label="繳款日期">{new Date(r.paymentDate).toLocaleDateString('zh-Hant')}</td>
                  <td data-label="金額">${roundCurrency(num(r.amountReceived)).toFixed(2)}</td>
                  <td data-label="操作">
                    <Link href={`/receipts/${r.id}/print`} target="_blank" rel="noopener">列印收據</Link>
                    <DeleteReceiptButton receiptId={r.id} documentNo={r.documentNo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </PageLayout>
  );
}
