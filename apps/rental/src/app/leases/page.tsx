import { redirect } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getLeasesForUser } from '@/actions/lease';
import { PageLayout } from '@/components/PageLayout';

function num(n: unknown): number {
  if (typeof n === 'number') return n;
  if (typeof n === 'object' && n !== null && 'toString' in n) {
    return parseFloat((n as { toString: () => string }).toString()) || 0;
  }
  return 0;
}

export default async function LeasesPage() {
  const session = await getSession();
  if (!session) redirect('/login');

  const leases = await getLeasesForUser();

  const twoMonthsFromNow = new Date();
  twoMonthsFromNow.setMonth(twoMonthsFromNow.getMonth() + 2);
  const expiringLeases = leases.filter(
    (l) => l.endDate != null && new Date(l.endDate) <= twoMonthsFromNow
  );

  return (
    <PageLayout session={session}>
      <div className="page-header" style={{ marginTop: '1.5rem' }}>
        <h1 style={{ margin: 0 }}>租約</h1>
        <div className="page-header-actions">
          <Link href="/leases/new" className="btn btn-primary">
            新增租約
          </Link>
        </div>
      </div>

      {expiringLeases.length > 0 && (
        <div
          id="expiring-leases"
          className="card dashboard-alert"
          style={{ marginTop: '1.5rem', borderColor: 'var(--warning, #f59e0b)', background: 'rgba(245, 158, 11, 0.06)' }}
        >
          <h2 className="dashboard-alert-title">待續租約 Expiring Leases</h2>
          <p className="dashboard-alert-desc">
            以下租約將於兩個月內到期，請盡快安排續約。
          </p>
          <table className="table table-mobile-cards" style={{ marginTop: '1rem' }}>
            <thead>
              <tr>
                <th>租客</th>
                <th>房間</th>
                <th>物業</th>
                <th>到期日</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {expiringLeases.map((l) => (
                <tr key={l.id}>
                  <td data-label="租客">
                    {l.tenantRef.nameChinese} / {l.tenantRef.nameEnglish}
                  </td>
                  <td data-label="房間">
                    <Link href={`/rooms/${l.room.id}`}>{l.room.name}</Link>
                  </td>
                  <td data-label="物業">
                    <Link href={`/properties/${l.room.property.id}`}>
                      {l.room.property.name || l.room.property.addressChinese}
                    </Link>
                  </td>
                  <td data-label="到期日">
                    {l.endDate ? new Date(l.endDate).toLocaleDateString('zh-Hant') : '—'}
                  </td>
                  <td data-label="">
                    <Link href={`/leases/${l.id}/edit`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem' }}>
                      編輯
                    </Link>
                    <Link href={`/leases/${l.id}/print`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem', marginLeft: '0.25rem' }} target="_blank" rel="noopener">
                      列印
                    </Link>
                    <Link href={`/leases/${l.id}/edit#lease-documents`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem', marginLeft: '0.25rem' }}>
                      文件
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ marginBottom: '1rem' }}>租約列表</h2>
        {leases.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無租約記錄</p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>租客</th>
                <th>房間</th>
                <th>物業</th>
                <th>起租日</th>
                <th>到期日</th>
                <th>租金</th>
                <th>按金</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {leases.map((l) => (
                <tr key={l.id}>
                  <td data-label="租客">
                    {l.tenantRef.nameChinese} / {l.tenantRef.nameEnglish}
                  </td>
                  <td data-label="房間">
                    <Link href={`/rooms/${l.room.id}`}>{l.room.name}</Link>
                  </td>
                  <td data-label="物業">
                    <Link href={`/properties/${l.room.property.id}`}>
                      {l.room.property.name || l.room.property.addressChinese}
                    </Link>
                  </td>
                  <td data-label="起租日">
                    {l.startDate ? new Date(l.startDate).toLocaleDateString('zh-Hant') : '—'}
                  </td>
                  <td data-label="到期日">
                    {l.endDate ? new Date(l.endDate).toLocaleDateString('zh-Hant') : '—'}
                  </td>
                  <td data-label="租金">
                    {l.rent != null ? `$${num(l.rent).toLocaleString()}` : '—'}
                  </td>
                  <td data-label="按金">
                    {l.deposit != null ? `$${num(l.deposit).toLocaleString()}` : '—'}
                  </td>
                  <td data-label="">
                    <Link href={`/leases/${l.id}/edit`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem' }}>
                      編輯
                    </Link>
                    <Link href={`/leases/${l.id}/print`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem', marginLeft: '0.25rem' }} target="_blank" rel="noopener">
                      列印
                    </Link>
                    <Link href={`/leases/${l.id}/edit#lease-documents`} className="btn" style={{ padding: '0.25rem 0.5rem', fontSize: '0.875rem', marginLeft: '0.25rem' }}>
                      文件
                    </Link>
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
