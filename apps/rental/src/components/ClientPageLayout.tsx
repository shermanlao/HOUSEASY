'use client';

export interface ClientPageLayoutProps {
  breadcrumb?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function ClientPageLayout({ breadcrumb, children, style }: ClientPageLayoutProps) {
  return (
    <div style={style}>
      {breadcrumb && <div className="mb-6">{breadcrumb}</div>}
      {children}
    </div>
  );
}