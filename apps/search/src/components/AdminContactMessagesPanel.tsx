"use client";

import { useTransition } from "react";
import { markContactMessageRead } from "@/actions/contact-message-admin";

export type AdminContactMessageRow = {
  id: string;
  visitorName: string | null;
  topic: string;
  message: string;
  visitorContact: string | null;
  createdAt: string;
  readAt: string | null;
  readBy: string | null;
};

export function AdminContactMessagesPanel({ rows }: { rows: AdminContactMessageRow[] }) {
  const [pending, startTransition] = useTransition();

  function onMarkRead(id: string) {
    startTransition(async () => {
      await markContactMessageRead(id);
    });
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">訪客留言</h2>
        <p className="mt-2 text-sm text-slate-600">暫無留言。</p>
      </div>
    );
  }

  const unread = rows.filter((r) => !r.readAt).length;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-900">訪客留言</h2>
      <p className="mt-1 text-sm text-slate-600">
        網站「聯絡我們」收件匣（最新 {rows.length} 筆
        {unread > 0 ? `，${unread} 筆未讀` : ""}）。
      </p>
      <ul className="mt-4 divide-y divide-slate-100">
        {rows.map((row) => (
          <li key={row.id} className="py-4 first:pt-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-slate-900">{row.topic}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(row.createdAt).toLocaleString("zh-HK")}
                  {row.visitorName ? ` · ${row.visitorName}` : null}
                  {row.readAt ? (
                    <span className="text-slate-400">
                      {" "}
                      · 已讀（{row.readBy ?? "管理員"}）
                    </span>
                  ) : (
                    <span className="font-medium text-amber-700"> · 未讀</span>
                  )}
                </p>
              </div>
              {!row.readAt ? (
                <button
                  type="button"
                  className="btn-secondary shrink-0"
                  disabled={pending}
                  onClick={() => onMarkRead(row.id)}
                >
                  標記已讀
                </button>
              ) : null}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-800">{row.message}</p>
            {row.visitorContact ? (
              <p className="mt-2 text-sm text-slate-600">
                訪客聯絡方式：{row.visitorContact}
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-400">訪客未留下聯絡方式</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}