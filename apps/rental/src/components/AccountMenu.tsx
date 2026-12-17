'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Link } from '@/components/NavLink';

export type AccountMenuSession = {
  name: string;
  role: string;
};

type MenuItem =
  | { kind: 'link'; label: string; href: string; siteAbsolute?: boolean }
  | { kind: 'logout' };

function isAdmin(session: AccountMenuSession | null): boolean {
  return session?.role === 'ADMIN';
}

function menuItems(session: AccountMenuSession | null): MenuItem[] {
  if (!session) {
    return [{ kind: 'link', label: '登入', href: '/login' }];
  }
  const items: MenuItem[] = [{ kind: 'link', label: '租務管理', href: '/properties' }];
  if (isAdmin(session)) {
    items.push(
      { kind: 'link', label: '放盤審核', href: '/admin/listing-posts', siteAbsolute: true },
      { kind: 'link', label: '訪客留言', href: '/admin/contact-messages', siteAbsolute: true },
      { kind: 'link', label: '搜尋管理', href: '/admin/search' },
      { kind: 'link', label: '訪客監察', href: '/admin/visitors' },
      { kind: 'link', label: '用戶管理', href: '/admin/users' },
      { kind: 'link', label: '版本管理', href: '/admin/deploy' },
    );
  } else {
    items.push(
      { kind: 'link', label: '帳戶設定', href: '/account' },
      { kind: 'link', label: '免費放盤', href: '/post', siteAbsolute: true },
    );
  }
  items.push({ kind: 'logout' });
  return items;
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" strokeLinecap="round" />
    </svg>
  );
}

export function AccountMenu({ session }: { session: AccountMenuSession | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const items = menuItems(session);
  const label = session ? session.name : '帳戶';

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-1.5 text-slate-800 shadow-sm hover:bg-slate-50"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        title={label}
        onClick={() => setOpen((v) => !v)}
      >
        <UserIcon className="h-6 w-6" />
        <span className="sr-only">{label}</span>
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-50 mt-2 min-w-[11rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {items.map((item) =>
            item.kind === 'logout' ? (
              <form key="logout" action="/rental/api/auth/logout" method="POST">
                <button
                  type="submit"
                  role="menuitem"
                  className="block w-full px-4 py-2 text-left text-sm text-slate-800 hover:bg-slate-50"
                >
                  登出
                </button>
              </form>
            ) : item.siteAbsolute ? (
              <a
                key={item.href + item.label}
                role="menuitem"
                href={item.href}
                className="block px-4 py-2 text-sm text-slate-800 no-underline hover:bg-slate-50"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.href + item.label}
                href={item.href}
                role="menuitem"
                className="block px-4 py-2 text-sm text-slate-800 no-underline hover:bg-slate-50"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}