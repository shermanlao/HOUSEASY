import { cookies } from "next/headers";
import { jwtVerify } from "jose";

export type SiteSession = {
  name: string;
  email: string;
  role: string;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function readSiteSession(): Promise<SiteSession | null> {
  const token = (await cookies()).get("rentaleasy_session")?.value;
  const secret = process.env.JWT_SECRET?.trim();
  if (!token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const email = text(payload.email);
    const name = text(payload.name) || email || "已登入";
    return { name, email, role: text(payload.role) };
  } catch {
    return null;
  }
}

export async function requireAdminSession(): Promise<SiteSession> {
  const session = await readSiteSession();
  if (!session || session.role !== "ADMIN") {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export function isAdminSession(session: SiteSession | null): boolean {
  return session?.role === "ADMIN";
}