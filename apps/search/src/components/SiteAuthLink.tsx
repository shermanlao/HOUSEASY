import { AccountMenu } from "@/components/AccountMenu";
import { readSiteSession } from "@/lib/session";

export async function SiteAuthLink() {
  const session = await readSiteSession();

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
