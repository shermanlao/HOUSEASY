import { prisma } from '@/lib/db';

/** Whether the user may read a lease upload by storage key (key photos or lease documents). */
export async function userMayReadLeaseStorageKey(
  userId: string,
  role: string,
  storageKey: string
): Promise<boolean> {
  if (role === 'ADMIN') return true;
  const pendingPrefix = `pending/${userId.replace(/[^a-zA-Z0-9._-]/g, '_')}/`;
  if (storageKey.startsWith(pendingPrefix)) return true;
  const m = storageKey.match(/^leases\/([^/]+)\//);
  if (!m) return false;
  const leaseId = m[1];
  const lease = await prisma.lease.findUnique({
    where: { id: leaseId },
    include: {
      room: { select: { property: { select: { owners: { select: { userId: true } } } } } },
    },
  });
  if (!lease) return false;
  return lease.room.property.owners.some((o) => o.userId === userId);
}