import { RentalSubNav } from '@/components/RentalSubNav';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getSession } from '@/lib/auth';

export async function RentalChrome({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  return (
    <>
      <SiteHeader />
      <RentalSubNav role={session?.role} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <SiteFooter />
    </>
  );
}