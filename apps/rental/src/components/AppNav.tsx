import { Link } from '@/components/NavLink';
import { LogoutButton } from '@/components/LogoutButton';

export function AppNav({
  role,
}: {
  role?: string;
}) {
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
      {role === 'ADMIN' && <Link href="/admin/deploy">版本管理</Link>}
      {role === 'ADMIN' && <Link href="/admin/search">搜尋管理</Link>}
      {role === 'ADMIN' && <Link href="/admin/visitors">訪客監察</Link>}
      <LogoutButton />
    </nav>
  );
}