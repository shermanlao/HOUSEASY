import { AppNav } from '@/components/AppNav';

export function PageShell({
  children,
  role,
  name,
}: {
  children: React.ReactNode;
  role?: string;
  name?: string;
  propertyId?: string;
}) {
  return (
    <div className="container" style={{ paddingTop: '2rem' }}>
      <AppNav role={role} name={name} />
      {children}
    </div>
  );
}
