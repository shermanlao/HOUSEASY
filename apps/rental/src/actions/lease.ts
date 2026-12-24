'use server';

import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { canAccessProperty } from '@/lib/access';
import { landlordProfileFromUser, type LandlordProfile } from '@/lib/landlord-profile';
import { Prisma } from '@prisma/client';
import {
  parseCr109Status,
  parseRentDueDay,
  parseStampDutyStatus,
} from '@/lib/lease-form-parse';

export async function getLeasesForUser() {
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

  const where: Prisma.LeaseWhereInput =
    session.role === 'ADMIN'
      ? {}
      : ownedPropertyIds && ownedPropertyIds.length > 0
        ? { room: { propertyId: { in: ownedPropertyIds } } }
        : { room: { propertyId: 'impossible' } };

  return prisma.lease.findMany({
    where,
    include: {
      tenantRef: { select: { id: true, nameChinese: true, nameEnglish: true } },
      room: {
        include: {
          property: { select: { id: true, name: true, addressChinese: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** Get a single lease by ID for editing. Returns null if not found or no access. */
export async function getLeaseById(id: string) {
  const session = await requireAuth();
  const lease = await prisma.lease.findUnique({
    where: { id },
    include: {
      tenantRef: { select: { id: true, nameChinese: true, nameEnglish: true } },
      room: {
        include: {
          property: {
            select: { id: true, name: true, addressChinese: true },
          },
        },
      },
    },
  });
  if (!lease) return null;
  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: lease.room.property.id, userId: session.id },
    });
    if (!owned) return null;
  }
  return lease;
}

/** Get lease with full relations for printing tenancy agreement. Returns null if not found or no access. */
export async function getLeaseForPrint(id: string) {
  const session = await requireAuth();
  const lease = await prisma.lease.findUnique({
    where: { id },
    include: {
      tenantRef: true,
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
                      payments: {
                        select: {
                          bank: true,
                          account: true,
                          beneficiaryNameChinese: true,
                          beneficiaryNameEnglish: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!lease) return null;
  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: lease.room.propertyId, userId: session.id },
    });
    if (!owned) return null;
  }
  // Fallback: if no owner has payment details but current user owns the property, use their payments
  const owners = lease.room.property.owners ?? [];
  const hasAnyPayments = owners.some(
    (o) =>
      (o.user?.payments?.filter(
        (p) => p.bank || p.account || p.beneficiaryNameChinese || p.beneficiaryNameEnglish
      ).length ?? 0) > 0
  );
  if (!hasAnyPayments) {
    const userPayments = await prisma.payment.findMany({
      where: { userId: session.id },
      select: {
        bank: true,
        account: true,
        beneficiaryNameChinese: true,
        beneficiaryNameEnglish: true,
      },
    });
    const validPayments = userPayments.filter(
      (p) => p.bank || p.account || p.beneficiaryNameChinese || p.beneficiaryNameEnglish
    );
    if (validPayments.length > 0) {
      const owned = await prisma.propertyOwner.findFirst({
        where: { propertyId: lease.room.propertyId, userId: session.id },
      });
      if (owned || session.role === 'ADMIN') {
        (lease.room.property as { owners: typeof owners }).owners = [
          {
            userId: session.id,
            propertyId: lease.room.propertyId,
            user: { contact: null, name: session.name ?? '', payments: validPayments },
          },
          ...owners.filter((o) => o.userId !== session.id),
        ];
      }
    }
  }
  return lease;
}

const landlordUserSelect = {
  name: true,
  nameChinese: true,
  nameEnglish: true,
  landlordAddress: true,
  hkid: true,
  contact: true,
} as const;

/** Get current user's landlord profile for lease form fallback */
export async function getCurrentUserForLandlord(): Promise<LandlordProfile> {
  const session = await requireAuth();
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: landlordUserSelect,
  });
  return landlordProfileFromUser(user ?? {});
}

/** Prefill lease landlord section from a property's owner record(s). */
export async function getLandlordDefaultsForProperty(propertyId: string): Promise<LandlordProfile | null> {
  const session = await requireAuth();
  if (!(await canAccessProperty(propertyId, session))) return null;

  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    include: {
      owners: {
        include: { user: { select: landlordUserSelect } },
        orderBy: { userId: 'asc' },
      },
    },
  });
  if (!property) return null;

  const owners = property.owners ?? [];
  if (owners.length === 0) {
    const self = await prisma.user.findUnique({
      where: { id: session.id },
      select: landlordUserSelect,
    });
    return landlordProfileFromUser(self ?? {});
  }

  const preferred = owners.find((o) => o.userId === session.id) ?? owners[0];
  return landlordProfileFromUser(preferred.user);
}

/** Get leases for rooms in a property, ordered by updatedAt desc (most recent first). Used for statement form. */
export async function getLeasesForProperty(propertyId: string) {
  const session = await requireAuth();
  const owned = await prisma.propertyOwner.findFirst({
    where: { propertyId, userId: session.id },
  });
  if (!owned && session.role !== 'ADMIN') return [];

  return prisma.lease.findMany({
    where: { room: { propertyId } },
    select: {
      id: true,
      roomId: true,
      tenantId: true,
      startDate: true,
      endDate: true,
      duration: true,
      rent: true,
      updatedAt: true,
      tenantRef: { select: { nameChinese: true, nameEnglish: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

export async function createLease(formData: FormData) {
  const session = await requireAuth();
  const tenantId = formData.get('tenantId') as string;
  const roomId = formData.get('roomId') as string;

  if (!tenantId || !roomId) {
    return { error: '請選擇租客及房間' };
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { property: true },
  });
  if (!room) return { error: '房間不存在' };

  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: room.propertyId, userId: session.id },
    });
    if (!owned) return { error: '權限不足' };
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return { error: '租客不存在' };

  const issueDateStr = formData.get('issueDate') as string;
  const signDateStr = formData.get('signDate') as string;
  const startDateStr = formData.get('startDate') as string;
  const endDateStr = formData.get('endDate') as string;
  const duration = (formData.get('duration') as string)?.trim() || null;
  const rentStr = formData.get('rent') as string;
  const depositStr = formData.get('deposit') as string;
  const remarks = (formData.get('remarks') as string)?.trim() || null;
  const rentDueDay = parseRentDueDay(formData.get('rentDueDay') as string);
  const stampDutyStatus = parseStampDutyStatus(formData.get('stampDutyStatus') as string);
  const cr109Status = parseCr109Status(formData.get('cr109Status') as string);

  const { reading, equipment, landlord, tenantJson, schedule2 } = parseJsonFields(formData);

  const created = await prisma.lease.create({
    data: {
      tenantId,
      roomId,
      issueDate: issueDateStr ? new Date(issueDateStr) : null,
      signDate: signDateStr ? new Date(signDateStr) : null,
      startDate: startDateStr ? new Date(startDateStr) : null,
      endDate: endDateStr ? new Date(endDateStr) : null,
      duration,
      ...(reading != null && { reading }),
      ...(equipment != null && { equipment }),
      ...(landlord != null && { landlord }),
      ...(tenantJson != null && { tenant: tenantJson }),
      ...(schedule2 != null && { schedule2 }),
      rent: rentStr && !isNaN(parseFloat(rentStr)) ? parseFloat(rentStr) : null,
      deposit: depositStr && !isNaN(parseFloat(depositStr)) ? parseFloat(depositStr) : null,
      remarks,
      rentDueDay,
      stampDutyStatus,
      cr109Status,
    },
  });
  return { success: true, id: created.id };
}

function parseJsonFields(formData: FormData) {
  const parseOrNull = (val: string | null | undefined): Prisma.InputJsonValue | null | undefined => {
    if (val == null || val === '') return null;
    try { return JSON.parse(val) as Prisma.InputJsonValue; } catch { return val; }
  };
  return {
    reading: parseOrNull(formData.get('reading') as string),
    equipment: parseOrNull(formData.get('equipment') as string),
    landlord: parseOrNull(formData.get('landlord') as string),
    tenantJson: parseOrNull(formData.get('tenantJson') as string),
    schedule2: parseOrNull(formData.get('schedule2') as string),
  };
}

export async function updateLease(formData: FormData) {
  const session = await requireAuth();
  const id = formData.get('id') as string;
  if (!id) return { error: '租約ID缺失' };

  const lease = await prisma.lease.findUnique({
    where: { id },
    include: { room: { include: { property: true } } },
  });
  if (!lease) return { error: '租約不存在' };

  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: lease.room.propertyId, userId: session.id },
    });
    if (!owned) return { error: '權限不足' };
  }

  const tenantId = (formData.get('tenantId') as string) || lease.tenantId;
  const roomId = (formData.get('roomId') as string) || lease.roomId;
  if (!tenantId || !roomId) return { error: '請選擇租客及房間' };

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { property: true },
  });
  if (!room) return { error: '房間不存在' };
  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: room.propertyId, userId: session.id },
    });
    if (!owned) return { error: '權限不足' };
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return { error: '租客不存在' };

  const issueDateStr = formData.get('issueDate') as string;
  const signDateStr = formData.get('signDate') as string;
  const startDateStr = formData.get('startDate') as string;
  const endDateStr = formData.get('endDate') as string;
  const duration = (formData.get('duration') as string)?.trim() || null;
  const rentStr = formData.get('rent') as string;
  const depositStr = formData.get('deposit') as string;
  const remarks = (formData.get('remarks') as string)?.trim() || null;
  const rentDueDay = parseRentDueDay(formData.get('rentDueDay') as string);
  const stampDutyStatus = parseStampDutyStatus(formData.get('stampDutyStatus') as string);
  const cr109Status = parseCr109Status(formData.get('cr109Status') as string);

  const { reading, equipment, landlord, tenantJson, schedule2 } = parseJsonFields(formData);

  const updateData: Parameters<typeof prisma.lease.update>[0]['data'] = {
    tenantId,
    roomId,
    issueDate: issueDateStr ? new Date(issueDateStr) : null,
    signDate: signDateStr ? new Date(signDateStr) : null,
    startDate: startDateStr ? new Date(startDateStr) : null,
    endDate: endDateStr ? new Date(endDateStr) : null,
    duration,
    rent: rentStr && !isNaN(parseFloat(rentStr)) ? parseFloat(rentStr) : null,
    deposit: depositStr && !isNaN(parseFloat(depositStr)) ? parseFloat(depositStr) : null,
    remarks,
    rentDueDay,
    stampDutyStatus,
    cr109Status,
  };
  if (reading !== undefined) updateData.reading = reading === null ? Prisma.DbNull : reading;
  if (equipment !== undefined) updateData.equipment = equipment === null ? Prisma.DbNull : equipment;
  if (landlord !== undefined) updateData.landlord = landlord === null ? Prisma.DbNull : landlord;
  if (tenantJson !== undefined) updateData.tenant = tenantJson === null ? Prisma.DbNull : tenantJson;
  if (schedule2 !== undefined) updateData.schedule2 = schedule2 === null ? Prisma.DbNull : schedule2;

  await prisma.lease.update({ where: { id }, data: updateData });
  return { success: true, id };
}

export async function getLeaseDocuments(leaseId: string) {
  const session = await requireAuth();
  const lease = await prisma.lease.findUnique({
    where: { id: leaseId },
    select: { room: { select: { propertyId: true } } },
  });
  if (!lease) return null;
  if (session.role !== 'ADMIN') {
    const owned = await prisma.propertyOwner.findFirst({
      where: { propertyId: lease.room.propertyId, userId: session.id },
    });
    if (!owned) return null;
  }
  return prisma.leaseDocument.findMany({
    where: { leaseId },
    orderBy: { createdAt: 'desc' },
  });
}
