import { redirect } from 'next/navigation';

/** Legacy entry for creating a statement — avoid redirecting to `/statements` (may be cached 308 → /tenancy). */
export default async function TenancyNewRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const propertyId = q.propertyId;
  const roomId = q.roomId;
  if (propertyId) {
    const qs = roomId ? `?roomId=${roomId}` : '';
    redirect(`/properties/${propertyId}/statements/new${qs}`);
  }
  redirect('/tenancy');
}