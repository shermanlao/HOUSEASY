import { redirect } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { getSession } from '@/lib/auth';
import { getLeaseById } from '@/actions/lease';
import { getTenantsForUser } from '@/actions/tenant';
import { getPropertiesForUser } from '@/actions/property';
import { PageLayout } from '@/components/PageLayout';
import { EditLeaseForm } from './EditLeaseForm';
import { activeRoomTenant } from '@/lib/room-tenant';

export default async function EditLeasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login');

  const { id } = await params;
  const [lease, tenants, properties] = await Promise.all([
    getLeaseById(id),
    getTenantsForUser(),
    getPropertiesForUser(),
  ]);

  if (!lease) {
    redirect('/leases');
  }

  const propertiesForForm = properties.map((p) => ({
    id: p.id,
    name: p.name || p.addressChinese || '未命名物業',
    rooms: (p.rooms ?? []).map((r) => ({
      id: r.id,
      name: r.name,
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

  const stampDutyStatus =
    lease.stampDutyStatus === 'stamped'
      ? ('stamped' as const)
      : lease.stampDutyStatus === 'not_started'
        ? ('not_started' as const)
        : ('' as const);
  const cr109Status =
    lease.cr109Status === 'submitted'
      ? ('submitted' as const)
      : lease.cr109Status === 'not_started'
        ? ('not_started' as const)
        : ('' as const);

  const leaseForForm = {
    id: lease.id,
    tenantId: lease.tenantId,
    roomId: lease.roomId,
    issueDate: lease.issueDate?.toISOString().slice(0, 10) ?? '',
    signDate: lease.signDate?.toISOString().slice(0, 10) ?? '',
    startDate: lease.startDate?.toISOString().slice(0, 10) ?? '',
    endDate: lease.endDate?.toISOString().slice(0, 10) ?? '',
    duration: lease.duration ?? '',
    rent: lease.rent != null ? String(lease.rent) : '',
    deposit: lease.deposit != null ? String(lease.deposit) : '',
    remarks: lease.remarks ?? '',
    reading: lease.reading != null ? JSON.stringify(lease.reading, null, 2) : '',
    equipment: lease.equipment != null ? JSON.stringify(lease.equipment, null, 2) : '',
    landlord: lease.landlord != null ? JSON.stringify(lease.landlord, null, 2) : '',
    tenantJson: lease.tenant != null ? JSON.stringify(lease.tenant, null, 2) : '',
    schedule2: lease.schedule2 != null ? JSON.stringify(lease.schedule2) : '',
    rentDueDay: lease.rentDueDay != null ? String(lease.rentDueDay) : '',
    stampDutyStatus,
    cr109Status,
  };

  const compliancePending =
    leaseForForm.stampDutyStatus === 'not_started' || leaseForForm.cr109Status === 'not_started';

  return (
    <PageLayout
      session={session}
      breadcrumb={
        <>
          <Link href="/leases">← 返回租約列表</Link>
          {' | '}
          <Link href={`/rooms/${lease.roomId}`}>房間詳情</Link>
          {' | '}
          <Link href={`/leases/${id}/print`} target="_blank" rel="noopener">
            列印租約
          </Link>
        </>
      }
    >
      <div className="card lease-form-card" style={{ marginTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h1 style={{ margin: 0 }}>編輯租約</h1>
          <Link href={`/leases/${id}/print`} className="btn btn-secondary" target="_blank" rel="noopener">
            列印租約
          </Link>
        </div>
        {compliancePending && leaseForForm.signDate && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.75rem',
              borderRadius: '6px',
              border: '1px solid var(--warning, #f59e0b)',
              background: 'rgba(245, 158, 11, 0.08)',
              fontSize: '0.875rem',
            }}
          >
            {leaseForForm.stampDutyStatus === 'not_started' && (
              <p style={{ margin: '0 0 0.25rem' }}>印花稅：尚未加蓋 — 建議於簽署後 30 日內完成。</p>
            )}
            {leaseForForm.cr109Status === 'not_started' && (
              <p style={{ margin: 0 }}>CR109：尚未提交 — 建議於簽署後一個月內提交。</p>
            )}
          </div>
        )}
        <EditLeaseForm
          lease={leaseForForm}
          properties={propertiesForForm}
          tenants={tenantsForForm}
        />
      </div>
    </PageLayout>
  );
}
