import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { assertLeaseRequiredForStatement, resolveMonthlyRentForTenant } from '@/actions/statement';
import { canAccessRoom } from '@/lib/access';
import { getNextStatementDocumentNo } from '@/lib/documentNo';

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const { roomId, tenantId, leaseId, periodStart, periodEnd, billings, rentings } = body;

    if (!roomId || !tenantId || !periodStart || !periodEnd) {
      return Response.json({ error: '請填寫必填欄位' }, { status: 400 });
    }

    if (!(await canAccessRoom(roomId, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant || tenant.roomId !== roomId) {
      return Response.json({ error: '租客不屬於此房間' }, { status: 400 });
    }
    if (!tenant.isActive) {
      return Response.json({ error: '只能選擇在住租客' }, { status: 400 });
    }

    const leaseCheck = await assertLeaseRequiredForStatement(roomId, leaseId);
    if ('error' in leaseCheck) {
      return Response.json({ error: leaseCheck.error }, { status: 400 });
    }

    const monthlyRent = await resolveMonthlyRentForTenant(tenantId, roomId);
    const documentNo = await getNextStatementDocumentNo();

    const stmt = await prisma.statement.create({
      data: {
        documentNo,
        roomId,
        tenantId,
        leaseId: leaseId!,
        monthlyRent,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        billings: {
          create: (billings || []).map((b: { issueDate: string; title: string; qty: number; unitRate: number; lastReading: number; thisReading: number; placement: number }) => ({
            issueDate: new Date(b.issueDate || periodEnd),
            title: b.title,
            qty: b.qty,
            unitRate: b.unitRate,
            lastReading: b.lastReading,
            thisReading: b.thisReading,
            placement: b.placement,
          })),
        },
        rentings: {
          create: (rentings || []).map((r: { lastPaymentDate: string; openingBalance: number; paymentReceived: number; placement: number }) => ({
            lastPaymentDate: new Date(r.lastPaymentDate),
            openingBalance: r.openingBalance,
            paymentReceived: r.paymentReceived,
            placement: r.placement,
          })),
        },
      },
    });
    return Response.json({ success: true, id: stmt.id });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '新增失敗' }, { status: 500 });
  }
}
