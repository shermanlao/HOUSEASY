export function PageShell({
  children,
}: {
  children: React.ReactNode;
  role?: string;
  name?: string;
  propertyId?: string;
}) {
  return <>{children}</>;
}