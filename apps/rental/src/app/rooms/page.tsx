import { redirect } from 'next/navigation';

/** Standalone room browsing is demoted; rooms are managed under each property. */
export default async function RoomsPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string }>;
}) {
  const { propertyId } = await searchParams;
  if (propertyId) {
    redirect(`/properties/${propertyId}/rooms`);
  }
  redirect('/properties');
}