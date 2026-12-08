import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { canAccessRoom } from '@/lib/access';
import { ACTIVE_TENANT_ERROR } from '@/lib/tenant';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    if (!(await canAccessRoom(id, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }
    const room = await prisma.room.findUnique({
      where: { id },
      include: {
        property: { include: { owners: { select: { userId: true } } } },
        tenants: { where: { isActive: true } },
        statements: {
          include: { tenant: true },
          orderBy: { periodStart: 'desc' },
        },
      },
    });
    if (!room) {
      return Response.json({ error: '房間不存在' }, { status: 404 });
    }
    return Response.json(room);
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
    if (!(await canAccessRoom(id, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const body = await request.json();
    const { name, monthlyRent, tenantId } = body as {
      name?: string;
      monthlyRent?: number | null;
      tenantId?: string | null;
    };

    const room = await prisma.room.findUnique({ where: { id } });
    if (!room) {
      return Response.json({ error: '房間不存在' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      const data: { name?: string; monthlyRent?: number | null } = {};
      if (typeof name === 'string' && name.trim()) data.name = name.trim();
      if (monthlyRent !== undefined) {
        if (monthlyRent != null && (typeof monthlyRent !== 'number' || monthlyRent < 0 || Number.isNaN(monthlyRent))) {
          throw new Error('INVALID_RENT');
        }
        data.monthlyRent = monthlyRent;
      }
      if (Object.keys(data).length > 0) {
        await tx.room.update({ where: { id }, data });
      }

      if (tenantId === undefined) return;

      await tx.tenant.updateMany({ where: { roomId: id, isActive: true }, data: { isActive: false } });

      if (!tenantId) return;

      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new Error('TENANT_NOT_FOUND');
      if (!(await canAccessRoom(tenant.roomId, session))) {
        throw new Error('TENANT_FORBIDDEN');
      }

      const otherActive = await tx.tenant.findFirst({
        where: { roomId: id, isActive: true, NOT: { id: tenantId } },
      });
      if (otherActive) throw new Error(ACTIVE_TENANT_ERROR);

      await tx.tenant.update({
        where: { id: tenantId },
        data: { roomId: id, isActive: true },
      });
    });

    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'UNAUTHORIZED') {
        return Response.json({ error: '請先登入' }, { status: 401 });
      }
      if (err.message === ACTIVE_TENANT_ERROR) {
        return Response.json({ error: ACTIVE_TENANT_ERROR }, { status: 400 });
      }
      if (err.message === 'TENANT_NOT_FOUND') {
        return Response.json({ error: '租客不存在' }, { status: 404 });
      }
      if (err.message === 'TENANT_FORBIDDEN') {
        return Response.json({ error: '無權限操作此租客' }, { status: 403 });
      }
      if (err.message === 'INVALID_RENT') {
        return Response.json({ error: '月租必須為 0 或以上' }, { status: 400 });
      }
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
    if (!(await canAccessRoom(id, session))) {
      return Response.json({ error: '權限不足' }, { status: 403 });
    }

    const room = await prisma.room.findUnique({
      where: { id },
      include: {
        _count: { select: { statements: true, leases: true } },
        tenants: { where: { isActive: true }, select: { id: true } },
      },
    });
    if (!room) {
      return Response.json({ error: '房間不存在' }, { status: 404 });
    }
    if (room._count.statements > 0) {
      return Response.json({ error: '此房間尚有關聯租單，無法刪除' }, { status: 400 });
    }
    if (room._count.leases > 0) {
      return Response.json({ error: '此房間尚有關聯租約，無法刪除' }, { status: 400 });
    }
    if (room.tenants.length > 0) {
      return Response.json({ error: '此房間尚有在住租客，無法刪除。請先遷出。' }, { status: 400 });
    }

    await prisma.room.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    return Response.json({ error: '刪除失敗' }, { status: 500 });
  }
}