import { cookies } from "next/headers";
import { jwtVerify } from "jose";

type Session = {
  name: string;
  role: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

async function readSession(): Promise<Session | null> {
  const token = (await cookies()).get("rentaleasy_session")?.value;
  const secret = process.env.JWT_SECRET?.trim();
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const name = text(payload.name) || text(payload.email) || "已登入";
    return { name, role: text(payload.role) };
  } catch {
    return null;
  }
}

export async function SiteAuthLink() {
  const session = await readSession();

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
      {session.role === "ADMIN" && (
        <a
          href="/rental/admin/search"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          搜尋管理
        </a>
      )}
    </div>
  );
}
