import { AppNav } from '@/components/AppNav';

export interface PageLayoutProps {
  session: { role: string; name?: string } | null;
  breadcrumb?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function PageLayout({ session, breadcrumb, children, style }: PageLayoutProps) {
  return (
    <div className="container" style={{ paddingTop: '2rem', ...style }}>
      <AppNav role={session?.role} name={session?.name} />
      {breadcrumb && <div style={{ marginTop: '1rem' }}>{breadcrumb}</div>}
      {children}
    </div>
  );
}