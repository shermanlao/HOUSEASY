import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getPropertiesForUser } from '@/actions/property';
import { PageShell } from '@/components/PageShell';
import { PropertiesListTable, type PropertyListRow } from './PropertiesListTable';

export default async function PropertiesPage() {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  const properties = await getPropertiesForUser();

  const rows: PropertyListRow[] = properties.map((p) => {
    const canEdit =
      session.role === 'ADMIN' || p.owners.some((o) => o.userId === session.id);
    const tenantCount = p.rooms.reduce(
      (n, r) => n + r.tenants.filter((t) => t.isActive).length,
      0
    );
    const statementCount = p.rooms.reduce((n, r) => n + r._count.statements, 0);
    return {
      id: p.id,
      displayName: p.name || p.addressChinese || '-',
      ownerNames:
        p.owners
          .map((o) => o.user.name)
          .filter(Boolean)
          .join(', ') || '—',
      addressChinese: p.addressChinese,
      addressEnglish: p.addressEnglish,
      roomCount: p._count.rooms,
      tenantCount,
      statementCount,
      canEdit,
      rooms: p.rooms.map((r) => {
        const active = r.tenants.find((t) => t.isActive);
        return {
          id: r.id,
          name: r.name,
          monthlyRent: r.monthlyRent,
          activeTenant: active
            ? {
                id: active.id,
                nameChinese: active.nameChinese,
                nameEnglish: active.nameEnglish,
              }
            : null,
          statementCount: r._count.statements,
          hasLease: r._count.leases > 0,
        };
      }),
    };
  });

  return (
    <PageShell role={session.role}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h1 style={{ margin: 0 }}>我的物業</h1>
        <Link href="/properties/new" className="btn btn-primary">
          新增物業
        </Link>
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        {properties.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無物業，請先新增。</p>
        ) : (
          <PropertiesListTable properties={rows} showOwnerColumn={session.role === 'ADMIN'} />
        )}
      </div>
    </PageShell>
  );
}