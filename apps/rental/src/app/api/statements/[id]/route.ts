import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { assertLeaseRequiredForStatement } from '@/actions/statement';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const stmt = await prisma.statement.findUnique({
      where: { id },
      include: {
        room: { include: { property: { select: { id: true, addressChinese: true } } } },
        tenant: true,
        billings: { orderBy: { placement: 'asc' } },
        rentings: { orderBy: { placement: 'asc' } },
      },
    });
    if (!stmt) {
      return Response.json({ error: '租單不存在' }, { status: 404 });
    }
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: stmt.room.propertyId, userId: session.id },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    return Response.json(stmt);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    return Response.json({ error: '載入失敗' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const body = await request.json();
    const { roomId, tenantId, leaseId, monthlyRent, periodStart, periodEnd, paymentDate, billings, rentings } = body;

    if (!roomId || !tenantId || !periodStart || !periodEnd) {
      return Response.json({ error: '請填寫必填欄位' }, { status: 400 });
    }

    const toDate = (s: string) => new Date((s.includes('T') ? s.split('T')[0] : s) + 'T12:00:00.000Z');

    const stmt = await prisma.statement.findUnique({
      where: { id },
      include: { room: { include: { property: { select: { id: true } } } } },
    });
    if (!stmt) {
      return Response.json({ error: '租單不存在' }, { status: 404 });
    }
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: stmt.room.propertyId, userId: session.id },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const leaseCheck = await assertLeaseRequiredForStatement(roomId, leaseId);
    if ('error' in leaseCheck) {
      return Response.json({ error: leaseCheck.error }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.billing.deleteMany({ where: { statementId: id } }),
      prisma.renting.deleteMany({ where: { statementId: id } }),
      prisma.statement.update({
        where: { id },
        data: {
          roomId,
          tenantId,
          leaseId: leaseId!,
          ...(typeof monthlyRent === 'number' && !isNaN(monthlyRent) && { monthlyRent }),
          periodStart: toDate(periodStart),
          periodEnd: toDate(periodEnd),
          paymentDate: paymentDate ? toDate(paymentDate) : null,
          billings: {
            create: (billings || []).map(
              (b: {
                issueDate: string;
                title: string;
                qty: number;
                unitRate: number;
                lastReading: number;
                thisReading: number;
                placement: number;
              }) => ({
                issueDate: toDate(b.issueDate || periodEnd),
                title: b.title,
                qty: b.qty,
                unitRate: b.unitRate,
                lastReading: b.lastReading,
                thisReading: b.thisReading,
                placement: b.placement,
              })
            ),
          },
          rentings: {
            create: (rentings || []).map(
              (r: {
                lastPaymentDate: string;
                openingBalance: number;
                paymentReceived: number;
                placement: number;
              }) => ({
                lastPaymentDate: toDate(r.lastPaymentDate),
                openingBalance: r.openingBalance,
                paymentReceived: r.paymentReceived,
                placement: r.placement,
              })
            ),
          },
        },
      }),
    ]);

    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '更新失敗' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const stmt = await prisma.statement.findUnique({
      where: { id },
      include: { room: { include: { property: { select: { id: true } } } } },
    });
    if (!stmt) {
      return Response.json({ error: '租單不存在' }, { status: 404 });
    }
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: stmt.room.propertyId, userId: session.id },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    await prisma.$transaction([
      prisma.receipt.deleteMany({ where: { statementId: id } }),
      prisma.billing.deleteMany({ where: { statementId: id } }),
      prisma.renting.deleteMany({ where: { statementId: id } }),
      prisma.statement.delete({ where: { id } }),
    ]);

    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return Response.json({ error: '刪除失敗' }, { status: 500 });
  }
}
