import type { PrismaClient } from "@prisma/client";
import {
  CONTACT_RATE_MAX_PER_IP,
  CONTACT_RATE_WINDOW_MS,
} from "@/lib/contact-message";

const memoryBuckets = new Map<string, { count: number; windowStart: number }>();

function pruneMemory(now: number) {
  for (const [key, bucket] of memoryBuckets) {
    if (now - bucket.windowStart > CONTACT_RATE_WINDOW_MS) {
      memoryBuckets.delete(key);
    }
  }
}

/** Fast per-process guard; complements DB count for restarts / multi-instance gaps. */
export function checkInMemoryContactRateLimit(ip: string): boolean {
  const now = Date.now();
  pruneMemory(now);
  const bucket = memoryBuckets.get(ip);
  if (!bucket || now - bucket.windowStart > CONTACT_RATE_WINDOW_MS) {
    memoryBuckets.set(ip, { count: 1, windowStart: now });
    return true;
  }
  if (bucket.count >= CONTACT_RATE_MAX_PER_IP) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export async function countRecentContactMessagesByIp(
  prisma: PrismaClient,
  ip: string,
  since: Date
): Promise<number> {
  return prisma.contactMessage.count({
    where: {
      clientIp: ip,
      createdAt: { gte: since },
    },
  });
}

export function contactRateLimitExceeded(recentCount: number): boolean {
  return recentCount >= CONTACT_RATE_MAX_PER_IP;
}