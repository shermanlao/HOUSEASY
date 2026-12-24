import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';

/** Legacy URL: account settings live on `/account`. */
export default async function EditAccountPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role === 'ADMIN') redirect('/admin/users');
  redirect('/account');
}