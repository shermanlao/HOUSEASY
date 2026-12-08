import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getRoom } from '@/actions/room';
import { getTenantsForRoomReassign } from '@/actions/tenant';
import { GenerateNewStatementButton } from './GenerateNewStatementButton';
import { StatementsTable } from './StatementsTable';
import { ReassignTenantForm } from './ReassignTenantForm';
import { rentalScopeLabel } from '@/lib/rental-scope';

export default async function RoomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const room = await getRoom(id);
  if (!room) notFound();

  const availableTenants = await getTenantsForRoomReassign(room.propertyId);

  /** Serialize for Client Components (Prisma Decimal/Date not supported) */
  const serializedTenants = availableTenants.map((t) => ({
    id: t.id,
    nameChinese: t.nameChinese,
    nameEnglish: t.nameEnglish,
    room: t.room
      ? {
          name: t.room.name,
          property: {
            name: t.room.property.name ?? '',
            addressChinese: t.room.property.addressChinese ?? '',
          },
        }
      : null,
  }));

  const serializedStatements = room.statements.map((s) => ({
    id: s.id,
    tenant: { nameChinese: s.tenant.nameChinese, nameEnglish: s.tenant.nameEnglish },
    lease: s.lease
      ? {
          startDate: s.lease.startDate?.toISOString() ?? null,
          endDate: s.lease.endDate?.toISOString() ?? null,
          duration: s.lease.duration,
        }
      : null,
    periodStart: s.periodStart.toISOString(),
    periodEnd: s.periodEnd.toISOString(),
  }));

  const canEdit =
    room.property.owners.some((o) => o.userId === session?.id) ||
    session?.role === 'ADMIN';
  const activeTenant = room.tenants.find((t) => t.isActive) ?? null;
  const hasLease = room._count.leases > 0;
  const scopeLabel = rentalScopeLabel(room, activeTenant);

  return (
    <PageLayout
      session={session}
      breadcrumb={
        <>
          <Link href={`/properties/${room.property.id}/rooms`}>← 此物業的房間</Link>
          {' | '}
          <Link href={`/properties/${room.property.id}`}>物業詳情</Link>
        </>
      }
    >

      <div className="page-header" style={{ marginTop: '1rem' }}>
        <div>
          <h1 style={{ margin: 0 }}>{room.name}</h1>
          <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>
            {room.property.name || room.property.addressChinese}
            {' · '}月租 ${Number(room.monthlyRent).toLocaleString()}
            {' · '}{scopeLabel}
          </p>
        </div>
        <div className="page-header-actions">
          {canEdit && (
            <>
              <Link href={`/rooms/${id}/edit`} className="btn">
                編輯房間
              </Link>
              <Link
                href={`/leases/new?propertyId=${room.property.id}&roomId=${id}`}
                className="btn"
              >
                新增租約（{scopeLabel === '成個物業出租' ? '成個物業' : '分間'}）
              </Link>
              {hasLease ? (
                <>
                  <Link
                    href={`/properties/${room.property.id}/statements/new?roomId=${id}`}
                    className="btn"
                  >
                    新增租單
                  </Link>
                  {room.statements.length > 0 && (
                    <GenerateNewStatementButton
                      propertyId={room.property.id}
                      roomId={room.id}
                      latestStatementId={room.statements[0].id}
                    />
                  )}
                </>
              ) : (
                <span className="btn" style={{ opacity: 0.55, cursor: 'not-allowed' }} title="請先建立租約">
                  新增租單（需先有租約）
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <h2 style={{ margin: '0 0 1rem 0', fontSize: '1.25rem' }}>租客</h2>
        {canEdit && (
          <ReassignTenantForm
            roomId={id}
            currentTenantId={activeTenant?.id ?? null}
            availableTenants={serializedTenants}
          />
        )}
        {activeTenant ? (
          <div style={{ marginTop: '0.5rem' }}>
            <Link href={`/tenants/${activeTenant.id}/edit`}>
              {activeTenant.nameChinese} {activeTenant.nameEnglish}
            </Link>
          </div>
        ) : (
          <p style={{ color: 'var(--muted)', marginTop: '0.5rem' }}>尚無租客</p>
        )}
      </div>

      <div className="card" style={{ marginTop: '1.5rem' }} id="statements">
        <h2 style={{ margin: '0 0 1rem 0', fontSize: '1.25rem' }}>租單</h2>
        {room.statements.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>尚無租單</p>
        ) : (
          <StatementsTable statements={serializedStatements} />
        )}
      </div>
    </PageLayout>
  );
}
