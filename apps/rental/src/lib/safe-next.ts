/** Accept only same-site relative paths for post-login redirects. */
export function parseSafeNextPath(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || value.includes("\0")) return null;
  if (value.includes("://")) return null;
  return value;
}

export function isRentalAppPath(path: string): boolean {
  return path === "/rental" || path.startsWith("/rental/");
}

/** Strip /rental prefix for Next.js router.push under basePath. */
export function rentalRouterPath(path: string): string {
  if (path === "/rental") return "/";
  if (path.startsWith("/rental/")) return path.slice("/rental".length) || "/";
  return path;
}