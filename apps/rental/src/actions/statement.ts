'use server';

import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { roundCurrency } from '@/lib/format';
import { getNextStatementDocumentNo } from '@/lib/documentNo';

/**
 * Resolves monthlyRent for a statement based on tenant and room.
 * Use tenant.monthlyRent when:
 * 1. No statements exist for this tenant, OR
 * 2. lastStatement.monthlyRent !== tenant.monthlyRent AND tenant.updatedAt > lastStatement.updatedAt
 */
export async function resolveMonthlyRentForTenant(
  tenantId: string,
  roomId: string
): Promise<number> {
  const [tenant, room, lastStatement] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { monthlyRent: true, updatedAt: true },
    }),
    prisma.room.findUnique({
      where: { id: roomId },
      select: { monthlyRent: true },
    }),
    prisma.statement.findFirst({
      where: { tenantId },
      orderBy: { periodStart: 'desc' },
      select: { monthlyRent: true, updatedAt: true },
    }),
  ]);
  const roomRent = Number(room?.monthlyRent ?? 0);
  const tenantRent = tenant?.monthlyRent;
  if (!lastStatement) {
    return Number(tenantRent ?? roomRent ?? 0);
  }
  const lastStmtRent = lastStatement.monthlyRent;
  if (
    tenant &&
    tenantRent != null &&
    Number(lastStmtRent) !== Number(tenantRent) &&
    tenant.updatedAt > lastStatement.updatedAt
  ) {
    return Number(tenantRent);
  }
  return Number(lastStmtRent ?? tenantRent ?? roomRent ?? 0);
}

/**
 * Get default periodStart for a new statement.
 * When tenant has no statements: uses tenant.startDate if set; otherwise null.
 * When tenant has statements: returns null (caller uses last periodEnd + 1 day or similar).
 */
export async function getDefaultPeriodStartForTenant(tenantId: string): Promise<Date | null> {
  const [tenant, stmtCount] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { startDate: true },
    }),
    prisma.statement.count({ where: { tenantId } }),
  ]);
  if (stmtCount > 0) return null;
  return tenant?.startDate ?? null;
}

/** All statements across properties the user can access (for top-level 租單 list). */
export async function getStatementsForUser(propertyId?: string) {
  const session = await requireAuth();
  const ownedPropertyIds =
    session.role === 'ADMIN'
      ? undefined
      : (
          await prisma.propertyOwner.findMany({
            where: { userId: session.id },
            select: { propertyId: true },
          })
        ).map((o) => o.propertyId);

  const roomFilter =
    session.role === 'ADMIN'
      ? propertyId
        ? { propertyId }
        : {}
      : ownedPropertyIds && ownedPropertyIds.length > 0
        ? propertyId
          ? { propertyId }
          : { propertyId: { in: ownedPropertyIds } }
        : { propertyId: 'impossible' };

  return prisma.statement.findMany({
    where: { room: roomFilter },
    include: {
      tenant: true,
      lease: { select: { id: true, startDate: true, endDate: true, duration: true } },
      room: {
        include: {
          property: { select: { id: true, name: true, addressChinese: true } },
        },
      },
    },
    orderBy: { periodStart: 'desc' },
  });
}

export async function getStatementsForProperty(propertyId: string, tenantId?: string) {
  const session = await requireAuth();
  const owned = await prisma.propertyOwner.findFirst({
    where: { propertyId, userId: session.id },
  });
  if (!owned && session.role !== 'ADMIN') return [];

  const where: { room: { propertyId: string }; tenantId?: string } = { room: { propertyId } };
  if (tenantId) where.tenantId = tenantId;

  return prisma.statement.findMany({
    where,
    include: {
      tenant: true,
      lease: { select: { id: true, startDate: true, endDate: true, duration: true } },
      billings: { orderBy: { placement: 'asc' } },
      rentings: { orderBy: { placement: 'asc' } },
      receipts: true,
    },
    orderBy: { periodStart: 'desc' },
  });
}

/** Get all statements for a tenant (by tenantId). User must own the property of each statement's room. */
export async function getStatementsForTenant(tenantId: string) {
  const session = await requireAuth();
  const ownedPropertyIds =
    session.role === 'ADMIN'
      ? undefined
      : (
          await prisma.propertyOwner.findMany({
            where: { userId: session.id },
            select: { propertyId: true },
          })
        ).map((o) => o.propertyId);

  const roomFilter =
    session.role === 'ADMIN'
      ? {}
      : ownedPropertyIds && ownedPropertyIds.length > 0
        ? { propertyId: { in: ownedPropertyIds } }
        : { propertyId: 'impossible' };

  return prisma.statement.findMany({
    where: {
      tenantId,
      room: roomFilter,
    },
    include: {
      tenant: true,
      lease: { select: { id: true, startDate: true, endDate: true, duration: true } },
      room: {
        include: {
          property: { select: { id: true, name: true, addressChinese: true } },
        },
      },
      billings: { orderBy: { placement: 'asc' } },
      rentings: { orderBy: { placement: 'asc' } },
      receipts: true,
    },
    orderBy: { periodStart: 'desc' },
  });
}

export async function getStatement(id: string) {
  const session = await requireAuth();
  const stmt = await prisma.statement.findUnique({
    where: { id },
    include: {
      room: {
        include: {
          property: {
            include: {
              owners: {
                include: {
                  user: {
                    select: {
                      contact: true,
                      name: true,
                      payments: { select: { bank: true, account: true, beneficiaryNameChinese: true, beneficiaryNameEnglish: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      tenant: true,
      lease: true,
      billings: { orderBy: { placement: 'asc' } },
      rentings: { orderBy: { placement: 'asc' } },
      receipts: true,
    },
  });
  if (!stmt) return null;
  const owned = await prisma.propertyOwner.findFirst({
    where: { propertyId: stmt.room.propertyId, userId: session.id },
  });
  if (!owned && session.role !== 'ADMIN') return null;

  // Fallback: if no owner has payment details but current user owns the property, use their profile payments
  const owners = stmt.room.property.owners ?? [];
  const hasAnyPayments = owners.some(
    (o) => (o.user?.payments?.filter((p) => p.bank || p.account || p.beneficiaryNameChinese || p.beneficiaryNameEnglish).length ?? 0) > 0
  );
  if (!hasAnyPayments && (owned || session.role === 'ADMIN')) {
    const userPayments = await prisma.payment.findMany({
      where: { userId: session.id },
      select: { bank: true, account: true, beneficiaryNameChinese: true, beneficiaryNameEnglish: true },
    });
    const validPayments = userPayments.filter((p) => p.bank || p.account || p.beneficiaryNameChinese || p.beneficiaryNameEnglish);
    if (validPayments.length > 0) {
      if (owners.length > 0) {
        (stmt.room.property as { owners: typeof owners }).owners = [
          { ...owners[0], user: { ...owners[0].user, payments: validPayments } },
          ...owners.slice(1),
        ];
      } else {
        (stmt.room.property as { owners: typeof owners }).owners = [
          {
            userId: session.id,
            propertyId: stmt.room.propertyId,
            user: { contact: null, name: session.name ?? '', payments: validPayments },
          },
        ];
      }
    }
  }
  return stmt;
}

interface BillingInput {
  issueDate: Date;
  title: string;
  qty: number;
  unitRate: number;
  lastReading: number;
  thisReading: number;
  placement: number;
}

interface RentingInput {
  lastPaymentDate: Date;
  openingBalance: number;
  paymentReceived: number;
  placement: number;
}

/** Server-side guard: statements require an existing lease on the same room. */
export async function assertLeaseRequiredForStatement(roomId: string, leaseId: string | null | undefined) {
  if (!leaseId) {
    return { error: '請先建立租約，才可新增租單' } as const;
  }
  const lease = await prisma.lease.findFirst({
    where: { id: leaseId, roomId },
  });
  if (!lease) {
    return { error: '所選租約與房間不符' } as const;
  }
  return { lease } as const;
}

export async function createStatement(data: {
  roomId: string;
  tenantId: string;
  leaseId: string;
  periodStart: Date;
  periodEnd: Date;
  billings: BillingInput[];
  rentings: RentingInput[];
}) {
  const session = await requireAuth();
  const room = await prisma.room.findUnique({
    where: { id: data.roomId },
    include: { property: { select: { id: true } } },
  });
  if (!room) return { error: '房間不存在' };
  const owned = await prisma.propertyOwner.findFirst({
    where: { propertyId: room.propertyId, userId: session.id },
  });
  if (!owned && session.role !== 'ADMIN') {
    return { error: '權限不足' };
  }

  const leaseCheck = await assertLeaseRequiredForStatement(data.roomId, data.leaseId);
  if ('error' in leaseCheck) return { error: leaseCheck.error };

  const documentNo = await getNextStatementDocumentNo();
  await prisma.statement.create({
    data: {
      documentNo,
      roomId: data.roomId,
      tenantId: data.tenantId,
      leaseId: data.leaseId,
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      billings: {
        create: data.billings.map((b) => ({
          issueDate: b.issueDate,
          title: b.title,
          qty: b.qty,
          unitRate: b.unitRate,
          lastReading: b.lastReading,
          thisReading: b.thisReading,
          placement: b.placement,
        })),
      },
      rentings: {
        create: data.rentings.map((r) => ({
          lastPaymentDate: r.lastPaymentDate,
          openingBalance: r.openingBalance,
          paymentReceived: r.paymentReceived,
          placement: r.placement,
        })),
      },
    },
  });
  return { success: true };
}

/** periodStart = last statement periodEnd + 1 day; periodEnd = last day of that month. Uses UTC to avoid timezone shift in display. */
function getNextPeriodAfter(lastPeriodEnd: Date): { start: Date; end: Date } {
  const s = lastPeriodEnd.toISOString().split('T')[0].split('-').map(Number);
  const startDate = new Date(Date.UTC(s[0], s[1] - 1, s[2] + 1));
  const y = startDate.getUTCFullYear();
  const m = startDate.getUTCMonth();
  const periodEnd = new Date(Date.UTC(y, m + 1, 0));
  return { start: startDate, end: periodEnd };
}

/** Get duplicate defaults from a statement (no DB write). Use for 生成新租單 before user clicks 儲存. */
export async function getDuplicateStatementDefaults(
  statementId: string
): Promise<
  | {
      roomId: string;
      tenantId: string;
      propertyId: string;
      leaseId?: string | null;
      periodStart: string;
      periodEnd: string;
      monthlyRent: number;
      billings: { title: string; lastReading: number; thisReading: number; unitRate: number; issueDate: string }[];
      rentings: { lastPaymentDate: string; openingBalance: number; paymentReceived: number }[];
    }
  | { error: string }
> {
  const session = await requireAuth();
  const stmt = await prisma.statement.findUnique({
    where: { id: statementId },
    include: {
      room: { include: { property: { select: { id: true } } } },
      billings: { orderBy: { placement: 'asc' } },
      rentings: { orderBy: { placement: 'asc' } },
    },
  });
  if (!stmt) return { error: '租單不存在' };
  const owned = await prisma.propertyOwner.findFirst({
    where: { propertyId: stmt.room.propertyId, userId: session.id },
  });
  if (!owned && session.role !== 'ADMIN') {
    return { error: '權限不足' };
  }

  const { start: periodStart, end: periodEnd } = getNextPeriodAfter(stmt.periodEnd);
  const monthlyRent =
    stmt.monthlyRent ?? (await resolveMonthlyRentForTenant(stmt.tenantId, stmt.roomId));

  const toYMD = (d: Date) => d.toISOString().split('T')[0];

  return {
    roomId: stmt.roomId,
    tenantId: stmt.tenantId,
    propertyId: stmt.room.propertyId,
    leaseId: stmt.leaseId ?? undefined,
    periodStart: toYMD(periodStart),
    periodEnd: toYMD(periodEnd),
    monthlyRent: roundCurrency(Number(monthlyRent)),
    billings: stmt.billings.map((b) => ({
      title: b.title,
      lastReading: roundCurrency(Number(b.thisReading)),
      thisReading: roundCurrency(Number(b.thisReading)),
      unitRate: roundCurrency(Number(b.unitRate)),
      issueDate: toYMD(periodEnd),
    })),
    rentings: stmt.rentings.map((r) => ({
      lastPaymentDate: toYMD(r.lastPaymentDate),
      openingBalance: roundCurrency(Number(r.openingBalance)),
      paymentReceived: roundCurrency(Number(r.paymentReceived)),
    })),
  };
}

