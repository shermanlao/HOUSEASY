import { Link } from '@/components/NavLink';
import { AccountMenu } from '@/components/AccountMenu';

export function AppNav({
  role,
  name,
}: {
  role?: string;
  name?: string;
}) {
  const session = role ? { role, name: name || '帳戶' } : null;

  return (
    <nav className="nav">
      <Link href="/">首頁</Link>
      <Link href="/properties">物業</Link>
      <Link href="/tenants">租客</Link>
      <Link href="/leases">租約</Link>
      <Link href="/statements">租單</Link>
      {role === 'ADMIN' ? (
        <Link href="/admin/users">用戶</Link>
      ) : (
        <Link href="/account">用戶</Link>
      )}
      <AccountMenu session={session} />
    </nav>
  );
}