import { getLandlordDefaultsForProperty } from '@/actions/lease';
import { NextResponse } from 'next/server';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const profile = await getLandlordDefaultsForProperty(id);
    if (!profile) {
      return NextResponse.json({ error: '找不到物業或權限不足' }, { status: 404 });
    }
    return NextResponse.json(profile);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: '請先登入' }, { status: 401 });
    }
    console.error(err);
    return NextResponse.json({ error: '讀取失敗' }, { status: 500 });
  }
}