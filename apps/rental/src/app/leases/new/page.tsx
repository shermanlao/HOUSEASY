import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getTenantsForUser } from '@/actions/tenant';
import { getPropertiesForUser } from '@/actions/property';
import { getCurrentUserForLandlord } from '@/actions/lease';
import { PageLayout } from '@/components/PageLayout';
import { AddLeaseForm } from '../AddLeaseForm';
import { activeRoomTenant } from '@/lib/room-tenant';

export default async function NewLeasePage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string; roomId?: string }>;
}) {
  const session = await getSession();
  const { propertyId: initialPropertyId, roomId: initialRoomId } = await searchParams;
  const [tenants, properties, landlordUser] = await Promise.all([
    getTenantsForUser(),
    getPropertiesForUser(),
    getCurrentUserForLandlord(),
  ]);

  const propertiesForForm = properties.map((p) => ({
    id: p.id,
    name: p.name || p.addressChinese || '未命名物業',
    rooms: (p.rooms ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      monthlyRent: Number(r.monthlyRent ?? 0),
      tenant: (() => {
        const t = activeRoomTenant(r.tenants ?? []);
        return t ? { id: t.id, nameChinese: t.nameChinese, nameEnglish: t.nameEnglish } : null;
      })(),
    })),
  }));

  const tenantsForForm = tenants.map((t) => ({
    id: t.id,
    nameChinese: t.nameChinese,
    nameEnglish: t.nameEnglish,
    roomId: t.room?.id ?? null,
  }));

  return (
    <PageLayout
      session={session}
      breadcrumb={<Link href="/leases">← 返回租約列表</Link>}
    >
      <div className="card" style={{ marginTop: '1rem', maxWidth: '600px' }}>
        <h1>新增租約</h1>
        {propertiesForForm.length === 0 || tenants.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>請先新增物業、房間及租客</p>
        ) : (
          <AddLeaseForm
            properties={propertiesForForm}
            tenants={tenantsForForm}
            landlordUser={landlordUser}
            initialPropertyId={initialPropertyId}
            initialRoomId={initialRoomId}
          />
        )}
      </div>
    </PageLayout>
  );
}
