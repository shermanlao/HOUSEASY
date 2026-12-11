import { headers } from "next/headers";
import { redirect } from "next/navigation";

/** Redirect to an absolute path on the public site (outside /rental basePath). */
export async function redirectToPublicPath(path: string): Promise<never> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "houseasy.io";
  const proto = h.get("x-forwarded-proto") ?? "https";
  redirect(`${proto}://${host}${path}`);
}