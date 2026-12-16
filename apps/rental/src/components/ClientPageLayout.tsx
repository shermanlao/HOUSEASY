'use client';

import { useState, useEffect } from 'react';
import { AppNav } from '@/components/AppNav';
import { withBasePath } from '@/lib/base-path';

export interface ClientPageLayoutProps {
  breadcrumb?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function ClientPageLayout({ breadcrumb, children, style }: ClientPageLayoutProps) {
  const [session, setSession] = useState<{ role?: string; name?: string }>({});

  useEffect(() => {
    fetch(withBasePath('/api/auth/session'))
      .then((res) => res.json())
      .then((data) => {
        setSession({
          role: typeof data?.role === 'string' ? data.role : undefined,
          name: typeof data?.name === 'string' ? data.name : undefined,
        });
      })
      .catch(() => setSession({}));
  }, []);

  return (
    <div className="container" style={{ paddingTop: '2rem', ...style }}>
      <AppNav role={session.role} name={session.name} />
      {breadcrumb && <div style={{ marginTop: '1rem' }}>{breadcrumb}</div>}
      {children}
    </div>
  );
}