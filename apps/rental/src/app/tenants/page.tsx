import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getTenantsForUser } from '@/actions/tenant';
import { getPropertiesForUser } from '@/actions/property';
import { PageLayout } from '@/components/PageLayout';
import { TENANT_ID_NUMBER_LABEL } from '@/lib/identity-labels';
import { DeleteTenantButton } from './DeleteTenantButton';

export default async function TenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string }>;
}) {
  const session = await getSession();
  const { propertyId } = await searchParams;
  const [tenants, properties] = await Promise.all([
    getTenantsForUser(propertyId),
    getPropertiesForUser(),
  ]);

  return (
    <PageLayout
      session={session}
      breadcrumb={<Link href="/properties">← 返回物業列表</Link>}
    >

      <div className="page-header" style={{ marginTop: '1rem' }}>
        <h1 style={{ margin: 0 }}>租客</h1>
        <div className="page-header-actions">
          <Link href="/tenants/new" className="btn btn-primary">
            新增租客
          </Link>
          <form method="get" action="/tenants" className="form-row" style={{ margin: 0 }}>
            <div className="form-group" style={{ marginBottom: 0, flex: 1, minWidth: 0 }}>
              <select
                key={propertyId ?? 'all'}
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
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        {tenants.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無租客</p>
        ) : (
          <table className="table table-mobile-cards">
            <thead>
              <tr>
                <th>姓名（中文）</th>
                <th>姓名（英文）</th>
                <th>房間</th>
                <th>物業</th>
                <th>電話</th>
                <th>{TENANT_ID_NUMBER_LABEL}</th>
                <th>類型</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <tr key={t.id}>
                  <td data-label="姓名（中文）">{t.nameChinese}</td>
                  <td data-label="姓名（英文）">{t.nameEnglish}</td>
                  <td data-label="房間">
                    {t.room ? (
                      <Link href={`/properties/${t.room.property.id}/rooms`}>
                        {t.room.name}
                      </Link>
                    ) : (
                      <span style={{ color: 'var(--muted)' }}>未指派</span>
                    )}
                  </td>
                  <td data-label="物業">
                    {t.room ? (
                      <Link href={`/properties/${t.room.property.id}`}>
                        {t.room.property.name || t.room.property.addressChinese}
                      </Link>
                    ) : (
                      <span style={{ color: 'var(--muted)' }}>-</span>
                    )}
                  </td>
                  <td data-label="電話">{t.phone}</td>
                  <td data-label={TENANT_ID_NUMBER_LABEL}>{t.passportOrHkid || '-'}</td>
                  <td data-label="類型">{t.isWholeUnit ? '全單位' : '-'}</td>
                  <td data-label="操作">
                    <Link href={`/tenants/${t.id}/edit`}>編輯</Link>
                    {' | '}
                    <Link href={`/tenants/${t.id}/statements`}>租單</Link>
                    {' | '}
                    <DeleteTenantButton tenantId={t.id} tenantName={`${t.nameChinese} ${t.nameEnglish}`} />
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
