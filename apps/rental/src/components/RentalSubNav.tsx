'use client';

import { usePathname } from 'next/navigation';
import { Link } from '@/components/NavLink';

const RENTAL_LINKS = [
  { href: '/properties', label: '物業', match: (p: string) => p === '/properties' || p.startsWith('/properties/') },
  { href: '/tenants', label: '租客', match: (p: string) => p === '/tenants' || p.startsWith('/tenants/') },
  { href: '/leases', label: '租約', match: (p: string) => p === '/leases' || p.startsWith('/leases/') },
  {
    href: '/statements',
    label: '租單',
    match: (p: string) =>
      p === '/statements' ||
      p.startsWith('/statements/') ||
      p === '/tenancy' ||
      p.startsWith('/tenancy/'),
  },
] as const;

function navLinkClass(active: boolean) {
  const base =
    'pb-3 text-sm font-medium text-slate-700 no-underline hover:text-slate-900';
  if (active) {
    return `${base} font-bold text-slate-900 border-b-2 border-slate-900`;
  }
  return base;
}

export function RentalSubNav({ role }: { role?: string }) {
  const pathname = usePathname() || '/';
  const usersHref = role === 'ADMIN' ? '/admin/users' : '/account';
  const usersActive =
    pathname === '/account' ||
    pathname.startsWith('/account/') ||
    pathname === '/admin/users' ||
    pathname.startsWith('/admin/users/');

  const homeActive = pathname === '/';

  return (
    <nav
      aria-label="租務管理"
      className="border-b border-slate-200 bg-white"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4">
        <Link href="/" className={navLinkClass(homeActive)}>
          首頁
        </Link>
        {RENTAL_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={navLinkClass(item.match(pathname))}
          >
            {item.label}
          </Link>
        ))}
        <Link href={usersHref} className={navLinkClass(usersActive)}>
          用戶
        </Link>
      </div>
    </nav>
  );
}