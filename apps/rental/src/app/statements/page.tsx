import { redirect } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getStatementsForUser } from '@/actions/statement';
import { getPropertiesForUser } from '@/actions/property';
import { PageLayout } from '@/components/PageLayout';
import { rentalScopeLabel } from '@/lib/rental-scope';

export default async function StatementsListPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');

  const { propertyId } = await searchParams;
  const [statements, properties] = await Promise.all([
    getStatementsForUser(propertyId || undefined),
    getPropertiesForUser(),
  ]);

  const selectedProperty = propertyId
    ? properties.find((p) => p.id === propertyId)
    : undefined;

  return (
    <PageLayout session={session}>
      <div className="page-header" style={{ marginTop: '1.5rem' }}>
        <h1 style={{ margin: 0 }}>租單</h1>
        <form method="get" action="/statements" className="form-row" style={{ margin: 0 }}>
          <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 0 }}>
            <select
              name="propertyId"
              defaultValue={propertyId || ''}
              style={{ padding: '0.5rem', borderRadius: '6px', width: '100%', minWidth: 0 }}
            >
              <option value="">全部物業</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name || p.addressChinese}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn">
            篩選
          </button>
        </form>
      </div>

      {selectedProperty && (
        <p style={{ color: 'var(--muted)', marginTop: '0.5rem' }}>
          篩選：{selectedProperty.name || selectedProperty.addressChinese}
          {' · '}
          <Link href={`/properties/${selectedProperty.id}/statements/new`}>新增租單（此物業）</Link>
        </p>
      )}

      <div className="card" style={{ marginTop: '1.5rem' }}>
        {statements.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>
            尚無租單。
            {properties.length > 0 && (
              <>
                {' '}
                請先於{' '}
                <Link href="/leases">租約</Link> 建立租約，再從{' '}
                <Link href="/properties">物業</Link> 或此頁新增租單。
              </>
            )}
          </p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>編號</th>
                <th>物業</th>
                <th>房間</th>
                <th>出租方式</th>
                <th>租客</th>
                <th>期數</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {statements.map((s) => (
                <tr key={s.id}>
                  <td data-label="編號">{s.documentNo}</td>
                  <td data-label="物業">
                    <Link href={`/properties/${s.room.property.id}`}>
                      {s.room.property.name || s.room.property.addressChinese}
                    </Link>
                  </td>
                  <td data-label="房間">
                    <Link href={`/rooms/${s.room.id}`}>{s.room.name}</Link>
                  </td>
                  <td data-label="出租方式">
                    {rentalScopeLabel(s.room, s.tenant)}
                  </td>
                  <td data-label="租客">
                    {s.tenant.nameChinese} {s.tenant.nameEnglish}
                  </td>
                  <td data-label="期數">
                    {new Date(s.periodStart).toLocaleDateString('zh-Hant')} 至{' '}
                    {new Date(s.periodEnd).toLocaleDateString('zh-Hant')}
                  </td>
                  <td data-label="操作">
                    <Link href={`/statements/${s.id}`}>檢視</Link>
                    {' | '}
                    <Link href={`/statements/${s.id}/print`} target="_blank">
                      列印租單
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