import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { buildVisitRecord, type VisitorIngestPayload } from '@/lib/visitor-log';
import { isVisitorIngestAuthorized } from '@/lib/visitor-ingest-auth';
import { enrichVisitWithSession } from '@/lib/visitor-session';

export async function POST(request: Request) {
  if (!isVisitorIngestAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: VisitorIngestPayload;
  try {
    body = (await request.json()) as VisitorIngestPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (request.headers.get('x-houseasy-internal-visit') === '1') {
    body.houseasyInternalVisit = true;
  }

  if (body.app !== 'search' && body.app !== 'rental') {
    return NextResponse.json({ error: 'Invalid app' }, { status: 400 });
  }

  const record = buildVisitRecord(body);
  if (!record) {
    return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
  }

  const visitedAt = new Date();
  const sessionFields = await enrichVisitWithSession(prisma, record, visitedAt);

  await prisma.siteVisit.create({
    data: {
      ...record,
      ...sessionFields,
      visitedAt,
    },
  });

  return NextResponse.json({ ok: true });
}