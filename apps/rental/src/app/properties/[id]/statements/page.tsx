import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getProperty } from '@/actions/property';
import { getStatementsForProperty } from '@/actions/statement';
import { getLeasesForProperty } from '@/actions/lease';

export default async function StatementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tenantId?: string }>;
}) {
  const { id } = await params;
  const { tenantId } = await searchParams;
  const session = await getSession();
  const property = await getProperty(id);
  if (!property) notFound();

  const [statements, propertyLeases] = await Promise.all([
    getStatementsForProperty(id, tenantId || undefined),
    getLeasesForProperty(id),
  ]);
  const canEdit = property.owners.some((o) => o.userId === session?.id) || session?.role === 'ADMIN';
  const hasAnyLease = propertyLeases.length > 0;

  return (
    <PageLayout
      session={session}
      breadcrumb={<Link href={`/properties/${id}`}>← 返回物業</Link>}
    >

      <div className="page-header" style={{ marginTop: '1rem' }}>
        <div>
          <h1 style={{ margin: 0 }}>租單列表</h1>
          <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>
            {property.addressChinese}
          </p>
        </div>
        {canEdit && (
          <div className="page-header-actions">
            <Link href={`/leases/new?propertyId=${id}`} className="btn">
              新增租約
            </Link>
            {hasAnyLease ? (
              <Link href={`/properties/${id}/statements/new`} className="btn btn-primary">
                新增租單
              </Link>
            ) : (
              <span className="btn btn-primary" style={{ opacity: 0.55, cursor: 'not-allowed' }} title="請先建立租約">
                新增租單（需先有租約）
              </span>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        {statements.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無租單</p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>租客</th>
                <th>租約</th>
                <th>開始日期</th>
                <th>結束日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((s) => (
                <tr key={s.id}>
                  <td data-label="租客">{s.tenant.nameChinese} {s.tenant.nameEnglish}</td>
                  <td data-label="租約">
                    {s.lease
                      ? `${s.lease.startDate ? new Date(s.lease.startDate).toLocaleDateString('zh-Hant') : '—'} 至 ${s.lease.endDate ? new Date(s.lease.endDate).toLocaleDateString('zh-Hant') : '—'}${s.lease.duration ? `（${s.lease.duration}）` : ''}`
                      : '—'}
                  </td>
                  <td data-label="開始日期">{new Date(s.periodStart).toLocaleDateString('zh-Hant')}</td>
                  <td data-label="結束日期">{new Date(s.periodEnd).toLocaleDateString('zh-Hant')}</td>
                  <td data-label="操作">
                    <Link href={`/statements/${s.id}`}>檢視</Link>
                    {' | '}
                    <Link href={`/statements/${s.id}/print`} target="_blank">列印租單</Link>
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
