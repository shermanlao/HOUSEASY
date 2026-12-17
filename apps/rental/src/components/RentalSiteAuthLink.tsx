import { AccountMenu } from '@/components/AccountMenu';
import { getSession } from '@/lib/auth';

export async function RentalSiteAuthLink() {
  const session = await getSession();

  return (
    <AccountMenu
      session={
        session
          ? { name: session.name, role: session.role }
          : null
      }
    />
  );
}