import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AdminContactMessagesPanel,
  type AdminContactMessageRow,
} from "@/components/AdminContactMessagesPanel";
import { prisma } from "@/lib/db";
import { isAdminSession, readSiteSession } from "@/lib/session";

export default async function AdminContactMessagesPage() {
  const session = await readSiteSession();
  if (!isAdminSession(session)) {
    redirect("/rental/login?next=/admin/contact-messages");
  }

  const messages = await prisma.contactMessage.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const rows: AdminContactMessageRow[] = messages.map((m) => ({
    id: m.id,
    visitorName: m.visitorName,
    topic: m.topic,
    message: m.message,
    visitorContact: m.visitorContact,
    createdAt: m.createdAt.toISOString(),
    readAt: m.readAt?.toISOString() ?? null,
    readBy: m.readBy,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">訪客留言</h1>
          <p className="mt-1 text-sm text-slate-600">
            以 {session?.name} 身份查閱網站「聯絡我們」留言（不會自動發送電郵或訊息予訪客）。
          </p>
        </div>
        <Link href="/admin/listing-posts" className="text-sm text-blue-600 hover:underline">
          放盤審核 →
        </Link>
      </div>
      <AdminContactMessagesPanel rows={rows} />
    </div>
  );
}