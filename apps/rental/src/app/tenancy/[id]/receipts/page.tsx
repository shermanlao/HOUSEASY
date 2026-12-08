import { redirect } from 'next/navigation';

export default async function TenancyReceiptsRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/statements/${id}/receipts`);
}