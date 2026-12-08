import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getPropertiesForUser } from '@/actions/property';
import { PageLayout } from '@/components/PageLayout';
import { AddTenantFormForTenantsPage } from './AddTenantFormForTenantsPage';

export default async function NewTenantPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string }>;
}) {
  const session = await getSession();
  const properties = await getPropertiesForUser();
  const { propertyId } = await searchParams;

  const propertiesForForm = properties.map((p) => ({
    id: p.id,
    name: p.name || p.addressChinese || '未命名物業',
    rooms: (p.rooms ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      monthlyRent: Number(r.monthlyRent),
    })),
  }));

  return (
    <PageLayout
      session={session}
      breadcrumb={<Link href="/tenants">← 返回租客列表</Link>}
    >
      <div className="card" style={{ marginTop: '1rem', maxWidth: '600px' }}>
        <h1>新增租客</h1>
        {propertiesForForm.length === 0 || propertiesForForm.every((p) => p.rooms.length === 0) ? (
          <p style={{ color: 'var(--muted)' }}>請先新增物業及房間</p>
        ) : (
          <AddTenantFormForTenantsPage
            properties={propertiesForForm}
            defaultPropertyId={propertyId}
          />
        )}
      </div>
    </PageLayout>
  );
}
