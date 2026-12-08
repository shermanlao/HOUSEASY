import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { resolveMonthlyRentForTenant, getDefaultPeriodStartForTenant } from '@/actions/statement';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id: tenantId } = await params;
    const { searchParams } = new URL(request.url);
    const roomId = searchParams.get('roomId');
    if (!roomId) {
      return Response.json({ error: 'roomId required' }, { status: 400 });
    }
    const [tenant, room] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId } }),
      prisma.room.findUnique({
        where: { id: roomId },
        select: { propertyId: true },
      }),
    ]);
    if (!tenant) return Response.json({ error: '租客不存在' }, { status: 404 });
    if (!room) return Response.json({ error: '房間不存在' }, { status: 404 });
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: room.propertyId, userId: session.id },
    });
    if (!owned && session.role !== 'ADMIN') {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    const [monthlyRent, defaultPeriodStart] = await Promise.all([
      resolveMonthlyRentForTenant(tenantId, roomId),
      getDefaultPeriodStartForTenant(tenantId),
    ]);
    return Response.json({
      monthlyRent,
      defaultPeriodStart: defaultPeriodStart?.toISOString().split('T')[0] ?? null,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    return Response.json({ error: '載入失敗' }, { status: 500 });
  }
}
