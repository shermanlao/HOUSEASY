import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getTenant } from '@/actions/tenant';
import { getStatementsForTenant } from '@/actions/statement';

export default async function TenantStatementsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const [tenant, statements] = await Promise.all([
    getTenant(id),
    getStatementsForTenant(id),
  ]);
  if (!tenant) notFound();

  return (
    <PageLayout
      session={session}
      breadcrumb={
        <>
          <Link href="/tenants">← 返回租客列表</Link>
          {' | '}
          <Link href={`/tenants/${id}/edit`}>編輯租客</Link>
        </>
      }
    >

      <div style={{ marginTop: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h1 style={{ margin: 0 }}>租單列表</h1>
        <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>
          {tenant.nameChinese} {tenant.nameEnglish}
        </p>
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        {statements.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無租單</p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>編號</th>
                <th>物業／房間</th>
                <th>租約</th>
                <th>開始日期</th>
                <th>結束日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((s) => (
                <tr key={s.id}>
                  <td data-label="編號">{s.documentNo}</td>
                  <td data-label="物業／房間">
                    <Link href={`/properties/${s.room.property.id}/rooms`}>
                      {s.room.property.name || s.room.property.addressChinese} / {s.room.name}
                    </Link>
                  </td>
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
