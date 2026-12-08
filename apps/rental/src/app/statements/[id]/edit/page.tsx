import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getStatement, resolveMonthlyRentForTenant } from '@/actions/statement';
import { getProperty } from '@/actions/property';
import { getLeasesForProperty } from '@/actions/lease';
import { roundCurrency } from '@/lib/format';
import { EditStatementForm } from './EditStatementForm';
import { activeRoomTenant } from '@/lib/room-tenant';

export default async function EditStatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const stmt = await getStatement(id);
  if (!stmt) notFound();

  const property = await getProperty(stmt.room.propertyId);
  if (!property) notFound();

  const canEdit =
    property.owners.some((o) => o.userId === session?.id) || session?.role === 'ADMIN';
  if (!canEdit) notFound();

  const resolvedMonthlyRent = await resolveMonthlyRentForTenant(stmt.tenantId, stmt.roomId);

  const leases = await getLeasesForProperty(stmt.room.propertyId);

  const initialStatement = {
    id: stmt.id,
    roomId: stmt.roomId,
    tenantId: stmt.tenantId,
    leaseId: stmt.leaseId ?? undefined,
    monthlyRent: roundCurrency(resolvedMonthlyRent),
    periodStart: stmt.periodStart.toISOString(),
    periodEnd: stmt.periodEnd.toISOString(),
    paymentDate: stmt.paymentDate?.toISOString() ?? null,
    billings: stmt.billings.map((b) => ({
      id: b.id,
      title: b.title,
      lastReading: roundCurrency(Number(b.lastReading)),
      thisReading: roundCurrency(Number(b.thisReading)),
      unitRate: roundCurrency(Number(b.unitRate)),
      issueDate: b.issueDate.toISOString(),
      placement: b.placement,
    })),
    rentings: stmt.rentings.map((r) => ({
      id: r.id,
      lastPaymentDate: r.lastPaymentDate.toISOString(),
      openingBalance: roundCurrency(Number(r.openingBalance)),
      paymentReceived: roundCurrency(Number(r.paymentReceived)),
      placement: r.placement,
    })),
  };

  const propertyForForm = {
    id: property.id,
    rooms: property.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      tenant: (() => {
        const t = activeRoomTenant(r.tenants ?? []);
        return t ? { id: t.id, nameChinese: t.nameChinese, nameEnglish: t.nameEnglish } : null;
      })(),
    })),
  };

  return (
    <PageLayout
      session={session}
      breadcrumb={
        <>
          <Link href={`/statements/${id}`}>← 返回租單詳情</Link>
          {' | '}
          <Link href={`/properties/${stmt.room.propertyId}/rooms`}>房間租單</Link>
        </>
      }
    >
      <h1 style={{ marginTop: '1rem' }}>編輯租單</h1>
      <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>
        {stmt.room.property.addressChinese}
      </p>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <EditStatementForm
          key={id}
          statementId={id}
          property={propertyForForm}
          initialStatement={initialStatement}
          leases={leases.map((l) => ({
            id: l.id,
            roomId: l.roomId,
            startDate: l.startDate?.toISOString().split('T')[0] ?? null,
            endDate: l.endDate?.toISOString().split('T')[0] ?? null,
            duration: l.duration,
            rent: l.rent != null ? Number(l.rent) : null,
            tenantName: `${l.tenantRef.nameChinese} ${l.tenantRef.nameEnglish}`,
          }))}
        />
      </div>
    </PageLayout>
  );
}
