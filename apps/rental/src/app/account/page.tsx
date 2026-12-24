import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { getOwnAccount } from '@/actions/account';
import { AccountForm } from './AccountForm';
import { PageShell } from '@/components/PageShell';

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role === 'ADMIN') redirect('/admin/users');

  const user = await getOwnAccount();
  if (!user) redirect('/login');

  return (
    <PageShell role={session.role}>
      <h1 style={{ marginTop: '1.5rem' }}>帳戶設定</h1>

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <AccountForm user={user} />
      </div>
    </PageShell>
  );
}