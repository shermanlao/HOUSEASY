import { Link } from '@/components/NavLink';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageLayout } from '@/components/PageLayout';
import { getProperty } from '@/actions/property';
import { getDuplicateStatementDefaults } from '@/actions/statement';
import { getLeasesForProperty } from '@/actions/lease';
import { CreateStatementForm } from '../CreateStatementForm';
import { rentalScopeLabel } from '@/lib/rental-scope';
import { activeRoomTenant } from '@/lib/room-tenant';

export default async function NewStatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ roomId?: string; duplicateFrom?: string }>;
}) {
  const { id } = await params;
  const { roomId: initialRoomId, duplicateFrom } = await searchParams;
  const session = await getSession();
  const property = await getProperty(id);
  if (!property) notFound();

  const canEdit = property.owners.some((o) => o.userId === session?.id) || session?.role === 'ADMIN';
  if (!canEdit) notFound();

  let initialDuplicateData: Awaited<ReturnType<typeof getDuplicateStatementDefaults>> | undefined = undefined;
  if (duplicateFrom) {
    const result = await getDuplicateStatementDefaults(duplicateFrom);
    if (!('error' in result) && result.propertyId === id) {
      initialDuplicateData = result;
    }
  }

  const leases = await getLeasesForProperty(id);
  const effectiveRoomId = initialRoomId ?? initialDuplicateData?.roomId;
  const effectiveRoom = effectiveRoomId
    ? property.rooms.find((r) => r.id === effectiveRoomId)
    : undefined;
  const scopeHint = effectiveRoom
    ? rentalScopeLabel(effectiveRoom, activeRoomTenant(effectiveRoom.tenants ?? []))
    : null;
  const suggestedLeaseId =
    initialDuplicateData?.leaseId ??
    (effectiveRoomId
      ? leases
          .filter((l) => l.roomId === effectiveRoomId)
          .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1))[0]?.id
      : undefined);

  /** Serialize for Client Components (Prisma Decimal/Date not supported) */
  const serializedProperty = {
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
      breadcrumb={<Link href={`/properties/${id}/statements`}>← 返回租單列表</Link>}
    >

      <h1 style={{ marginTop: '1rem' }}>{initialDuplicateData ? '生成新租單' : '新增租單'}</h1>
      <p style={{ color: 'var(--muted)', marginTop: '0.25rem' }}>
        {property.addressChinese}
        {scopeHint && (
          <>
            {' · '}
            <strong>{scopeHint}</strong>
          </>
        )}
      </p>
      <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
        必須先建立租約，才可新增租單。
      </p>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <CreateStatementForm
          property={serializedProperty}
          initialRoomId={initialRoomId ?? initialDuplicateData?.roomId ?? undefined}
          initialLeaseId={suggestedLeaseId}
          leases={leases.map((l) => ({
            id: l.id,
            roomId: l.roomId,
            startDate: l.startDate?.toISOString().split('T')[0] ?? null,
            endDate: l.endDate?.toISOString().split('T')[0] ?? null,
            duration: l.duration,
            rent: l.rent != null ? Number(l.rent) : null,
            tenantName: `${l.tenantRef.nameChinese} ${l.tenantRef.nameEnglish}`,
          }))}
          initialDuplicateData={initialDuplicateData}
        />
      </div>
    </PageLayout>
  );
}
