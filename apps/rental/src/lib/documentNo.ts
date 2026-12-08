import { prisma } from '@/lib/db';

/**
 * Format: ST-NNNNN (e.g., ST-00001) - Statement document number
 * Format: RC-NNNNN (e.g., RC-00001) - Receipt document number
 * Short (8 chars), human-readable, globally unique 5-digit sequence
 */
function parseSeq(documentNo: string, prefix: string): number {
  const match = documentNo.match(new RegExp(`^${prefix}-(\\d+)$`));
  return match ? parseInt(match[1], 10) : 0;
}

export async function getNextStatementDocumentNo(): Promise<string> {
  const prefix = 'ST';
  const existing = await prisma.statement.findMany({
    select: { documentNo: true },
  });
  const maxSeq =
    existing.length > 0
      ? Math.max(
          ...existing
            .map((r) => (r.documentNo ? parseSeq(r.documentNo, prefix) : 0))
            .filter((n) => !Number.isNaN(n)),
          0
        )
      : 0;
  return `${prefix}-${(maxSeq + 1).toString().padStart(5, '0')}`;
}

export async function getNextReceiptDocumentNo(): Promise<string> {
  const prefix = 'RC';
  const existing = await prisma.receipt.findMany({
    select: { documentNo: true },
  });
  const maxSeq =
    existing.length > 0
      ? Math.max(
          ...existing
            .map((r) => (r.documentNo ? parseSeq(r.documentNo, prefix) : 0))
            .filter((n) => !Number.isNaN(n)),
          0
        )
      : 0;
  return `${prefix}-${(maxSeq + 1).toString().padStart(5, '0')}`;
}
