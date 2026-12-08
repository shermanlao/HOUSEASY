import { AppNav } from '@/components/AppNav';

export function PageShell({
  children,
  role,
}: {
  children: React.ReactNode;
  role?: string;
  propertyId?: string;
}) {
  return (
    <div className="container" style={{ paddingTop: '2rem' }}>
      <AppNav role={role} />
      {children}
    </div>
  );
}
