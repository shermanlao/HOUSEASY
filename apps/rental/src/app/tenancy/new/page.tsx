import { redirect } from 'next/navigation';

export default async function TenancyNewRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const propertyId = q.propertyId;
  const roomId = q.roomId;
  const target = propertyId
    ? `/properties/${propertyId}/statements/new${roomId ? `?roomId=${roomId}` : ''}`
    : '/statements';
  redirect(target);
}