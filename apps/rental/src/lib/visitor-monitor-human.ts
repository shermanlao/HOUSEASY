import type { Prisma } from '@prisma/client';
import { Prisma as PrismaNamespace } from '@prisma/client';
import { classifyVisitorBot, type BotKind } from '@/lib/visitor-bot';

export const HOUSEASY_INTERNAL_UA =
  /houseasy[- ]?(checker|tester|internal|monitor)|cursor-grokbott?-http/i;

/** Automation scripts that send only the generic token (not a full browser UA). */
export function isBareMozillaAutomationUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return userAgent.trim() === 'Mozilla/5.0';
}

export function isHouseasyInternalUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return HOUSEASY_INTERNAL_UA.test(userAgent);
}

/** Effective bot class from stored fields + current UA rules (fixes historical rows). */
export function effectiveBotKindForMonitor(
  userAgent: string | null | undefined,
  storedBotKind: string | null | undefined,
  storedIsBot: boolean,
): BotKind | null {
  if (storedBotKind === 'ai_crawler' || storedBotKind === 'scraper') {
    return storedBotKind;
  }
  if (storedIsBot && !storedBotKind) return 'scraper';

  const fromUa = classifyVisitorBot(userAgent);
  if (fromUa) return fromUa;
  if (isBareMozillaAutomationUserAgent(userAgent)) return 'scraper';
  if (isHouseasyInternalUserAgent(userAgent)) return 'scraper';
  return null;
}

export function countsAsHumanVisitor(row: {
  userAgent?: string | null;
  isBot: boolean;
  botKind: string | null;
}): boolean {
  return effectiveBotKindForMonitor(row.userAgent, row.botKind, row.isBot) === null;
}

const STORED_BOT_HUMAN_MISMATCH: Prisma.SiteVisitWhereInput = {
  isBot: false,
  botKind: null,
};

/** Prisma filter for rows that contribute to 真人 / 不重複訪客 (read-time UA rules). */
export function humanVisitorMonitorWhere(): Prisma.SiteVisitWhereInput {
  return {
    ...STORED_BOT_HUMAN_MISMATCH,
    NOT: userAgentExcludedFromHumanMonitorWhere(),
  };
}

/**
 * Rows whose UA matches Houseasy / automation patterns but were ingested before rules existed.
 * Used under NOT { OR } inside humanVisitorMonitorWhere.
 */
export function userAgentExcludedFromHumanMonitorWhere(): Prisma.SiteVisitWhereInput {
  return {
    OR: [
      { userAgent: { contains: 'Python-urllib', mode: 'insensitive' } },
      { userAgent: { contains: 'Bun/', mode: 'insensitive' } },
      { userAgent: { contains: 'playwright', mode: 'insensitive' } },
      { userAgent: { contains: 'HeadlessChrome', mode: 'insensitive' } },
      { userAgent: { contains: 'Cursor-GrokBot', mode: 'insensitive' } },
      { userAgent: { equals: 'Mozilla/5.0' } },
      { userAgent: { contains: 'Houseasy-Internal', mode: 'insensitive' } },
      { userAgent: { contains: 'Houseasy-Tester', mode: 'insensitive' } },
      { userAgent: { contains: 'Houseasy-Checker', mode: 'insensitive' } },
      { userAgent: { contains: 'Houseasy Internal', mode: 'insensitive' } },
      { userAgent: { contains: 'curl/', mode: 'insensitive' } },
      { userAgent: { contains: 'python-requests', mode: 'insensitive' } },
    ],
  };
}

/** PostgreSQL regex negation for raw visitor analytics SQL. */
export function sqlExcludeNonHumanAutomationUserAgents(): PrismaNamespace.Sql {
  return PrismaNamespace.sql`
    AND (
      "userAgent" IS NULL
      OR (
        "userAgent" !~* ${'python-urllib|bun/|playwright|headlesschrome|cursor-grokbott?-http|^mozilla/5\\.0$|houseasy[- ]?(checker|tester|internal|monitor)|curl/|python-requests'}
      )
    )
  `;
}