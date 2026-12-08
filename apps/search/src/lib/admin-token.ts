export function isSearchAdminAuthorized(request: Request): boolean {
  const expected = process.env.SEARCH_ADMIN_TOKEN?.trim();
  if (!expected) return false;
  const auth = request.headers.get("authorization");
  if (auth === `Bearer ${expected}`) return true;
  return request.headers.get("x-search-admin-token") === expected;
}
