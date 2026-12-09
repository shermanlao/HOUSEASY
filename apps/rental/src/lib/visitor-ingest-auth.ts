export function visitorIngestToken(): string | undefined {
  return process.env.VISITOR_INGEST_TOKEN || process.env.SEARCH_ADMIN_TOKEN;
}

export function isVisitorIngestAuthorized(request: Request): boolean {
  const expected = visitorIngestToken();
  if (!expected) return false;

  const auth = request.headers.get('authorization');
  if (auth === `Bearer ${expected}`) return true;

  const header = request.headers.get('x-visitor-ingest-token');
  return header === expected;
}