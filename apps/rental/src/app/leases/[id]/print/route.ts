import { getLeaseForPrint } from '@/actions/lease';
import { renderTenancyAgreementHTML } from '@/lib/documents/tenancy-agreement-html';
import { NextResponse } from 'next/server';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const lease = await getLeaseForPrint(id);
  if (!lease) {
    return new NextResponse('Not Found', { status: 404 });
  }

  const html = renderTenancyAgreementHTML(lease);
  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
