import { randomBytes } from 'crypto';
import type { Prisma } from '@prisma/client';
import { VISIT_IDLE_MS } from '@/lib/visitor-log';
import { resolveEntrySource, type VisitorChannel } from '@/lib/visitor-source';

export function newVisitSessionId(): string {
  return randomBytes(12).toString('hex');
}

type BaseRecord = {
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  ipHash: string | null;
  botKind: string | null;
};

export async function enrichVisitWithSession(
  prisma: {
    siteVisit: {
      findFirst: (args: {
        where: Prisma.SiteVisitWhereInput;
        orderBy: { visitedAt: 'desc' };
        select: {
          visitSessionId: true;
          visitedAt: true;
          entryChannel: true;
          entrySourceLabel: true;
        };
      }) => Promise<{
        visitSessionId: string | null;
        visitedAt: Date;
        entryChannel: string | null;
        entrySourceLabel: string | null;
      } | null>;
    };
  },
  record: BaseRecord,
  visitedAt: Date,
): Promise<{
  visitSessionId: string;
  entryChannel: VisitorChannel;
  entrySourceLabel: string;
  continuesVisit: boolean;
}> {
  const entry = resolveEntrySource(record);

  if (!record.ipHash || record.botKind) {
    return {
      visitSessionId: newVisitSessionId(),
      entryChannel: entry.channel,
      entrySourceLabel: entry.label,
      continuesVisit: false,
    };
  }

  const idleCutoff = new Date(visitedAt.getTime() - VISIT_IDLE_MS);
  const previous = await prisma.siteVisit.findFirst({
    where: {
      ipHash: record.ipHash,
      isBot: false,
      botKind: null,
      visitedAt: { gte: idleCutoff, lte: visitedAt },
    },
    orderBy: { visitedAt: 'desc' },
    select: {
      visitSessionId: true,
      visitedAt: true,
      entryChannel: true,
      entrySourceLabel: true,
    },
  });

  if (
    previous?.visitSessionId &&
    previous.entryChannel &&
    previous.entrySourceLabel &&
    visitedAt.getTime() - previous.visitedAt.getTime() < VISIT_IDLE_MS
  ) {
    return {
      visitSessionId: previous.visitSessionId,
      entryChannel: previous.entryChannel as VisitorChannel,
      entrySourceLabel: previous.entrySourceLabel,
      continuesVisit: true,
    };
  }

  return {
    visitSessionId: newVisitSessionId(),
    entryChannel: entry.channel,
    entrySourceLabel: entry.label,
    continuesVisit: false,
  };
}