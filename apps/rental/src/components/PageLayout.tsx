export interface PageLayoutProps {
  session: { role: string; name?: string } | null;
  breadcrumb?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export function PageLayout({ breadcrumb, children, style }: PageLayoutProps) {
  return (
    <div style={style}>
      {breadcrumb && <div className="mb-6">{breadcrumb}</div>}
      {children}
    </div>
  );
}