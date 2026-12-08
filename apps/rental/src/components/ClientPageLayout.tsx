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
  const [role, setRole] = useState<string | undefined>(undefined);

  useEffect(() => {
    fetch(withBasePath('/api/auth/session'))
      .then((res) => res.json())
      .then((data) => setRole(typeof data?.role === 'string' ? data.role : undefined))
      .catch(() => setRole(undefined));
  }, []);

  return (
    <div className="container" style={{ paddingTop: '2rem', ...style }}>
      <AppNav role={role} />
      {breadcrumb && <div style={{ marginTop: '1rem' }}>{breadcrumb}</div>}
      {children}
    </div>
  );
}