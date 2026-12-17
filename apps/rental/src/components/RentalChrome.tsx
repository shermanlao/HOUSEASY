import { headers } from 'next/headers';
import { RentalSubNav } from '@/components/RentalSubNav';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getSession } from '@/lib/auth';
import { BASE_PATH } from '@/lib/base-path';

function isLoginPath(pathname: string): boolean {
  const loginPath = `${BASE_PATH}/login`;
  return pathname === loginPath || pathname === '/login';
}

export async function RentalChrome({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const pathname = (await headers()).get('x-rental-pathname') ?? '';
  const loginPage = isLoginPath(pathname);

  return (
    <>
      <SiteHeader />
      {loginPage ? null : <RentalSubNav role={session?.role} />}
      <main
        className={
          loginPage
            ? 'rental-main rental-main--login'
            : 'rental-main'
        }
      >
        {children}
      </main>
      <SiteFooter />
    </>
  );
}