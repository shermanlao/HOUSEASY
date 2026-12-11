import { isAdminSession, readSiteSession } from "@/lib/session";

export async function SiteAuthLink() {
  const session = await readSiteSession();

  if (!session) {
    return (
      <a
        href="/rental/login"
        className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
      >
        登入
      </a>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <a href="/rental" className="text-sm font-medium text-slate-900 hover:underline">
        {session.name}
      </a>
      {isAdminSession(session) && (
        <>
          <a
            href="/admin/listing-posts"
            className="text-sm font-medium text-slate-700 hover:text-slate-900"
          >
            放盤審核
          </a>
          <a
            href="/rental/admin/search"
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            搜尋管理
          </a>
        </>
      )}
    </div>
  );
}
