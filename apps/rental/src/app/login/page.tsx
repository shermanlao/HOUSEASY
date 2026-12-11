import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import {
  isRentalAppPath,
  parseSafeNextPath,
  rentalRouterPath,
} from '@/lib/safe-next';
import { redirectToPublicPath } from '@/lib/site-redirect';
import { LoginForm } from './LoginForm';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: PageProps) {
  const session = await getSession();
  const params = await searchParams;
  const nextRaw = params.next;
  const nextParam = Array.isArray(nextRaw) ? nextRaw[0] : nextRaw;
  const safeNext = parseSafeNextPath(nextParam);

  if (session) {
    if (safeNext && !isRentalAppPath(safeNext)) {
      await redirectToPublicPath(safeNext);
    }
    redirect(rentalRouterPath(safeNext ?? '/properties'));
  }

  return (
    <div className="container" style={{ paddingTop: '4rem', maxWidth: '400px' }}>
      <div className="card">
        <h1 style={{ marginBottom: '1.5rem' }}>登入</h1>
        <LoginForm next={safeNext} />
      </div>
    </div>
  );
}
