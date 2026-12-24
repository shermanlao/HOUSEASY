import { NextRequest, NextResponse } from 'next/server';
import { getLeasesForUser, createLease } from '@/actions/lease';
import { getSession } from '@/lib/auth';

const CACHE_CONTROL = 'private, max-age=60, stale-while-revalidate=300';

export async function GET(_request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    const leases = await getLeasesForUser();
    const res = NextResponse.json(leases);
    res.headers.set('Cache-Control', CACHE_CONTROL);
    return res;
  } catch (err) {
    console.error(err);
    return Response.json({ error: '載入失敗' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return Response.json({ error: '請先登入' }, { status: 401 });
    }
    const formData = await request.formData();
    const result = await createLease(formData);
    if ('error' in result) {
      return Response.json({ error: result.error }, { status: 400 });
    }
    return Response.json({ success: true, id: result.id });
  } catch (err) {
    console.error(err);
    return Response.json({ error: '新增失敗' }, { status: 500 });
  }
}
