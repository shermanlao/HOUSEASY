import { headers } from "next/headers";
import { redirect } from "next/navigation";

function publicOriginFromHeaders(get: (name: string) => string | null): string {
  const hostRaw = get("x-forwarded-host") ?? get("host") ?? "houseasy.io";
  const host = hostRaw.split(",")[0]?.trim() || "houseasy.io";
  const proto = get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

/** Public site origin as seen by the client (honours reverse-proxy forwarded headers). */
export function publicOriginFromRequest(request: Request): string {
  return publicOriginFromHeaders((name) => request.headers.get(name));
}

export function absolutePublicUrl(request: Request, pathname: string): URL {
  return new URL(pathname, publicOriginFromRequest(request));
}

/** Redirect to an absolute path on the public site (outside /rental basePath). */
export async function redirectToPublicPath(path: string): Promise<never> {
  const h = await headers();
  redirect(`${publicOriginFromHeaders((name) => h.get(name))}${path}`);
}