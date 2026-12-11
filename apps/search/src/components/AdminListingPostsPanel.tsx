"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  approveListingPost,
  rejectListingPost,
  removePublishedListingPost,
} from "@/actions/listing-post-admin";

export type AdminListingPostRow = {
  id: string;
  status: string;
  type: string;
  title: string;
  priceDisplay: string;
  district: string;
  estate: string;
  contactName: string;
  contactPhone: string;
  duplicateHint: string | null;
  publishedListingId: string | null;
  moderationNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
};

export function AdminListingPostsPanel({ posts }: { posts: AdminListingPostRow[] }) {
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(
    action: () => Promise<{ ok: boolean; error?: string; listingId?: string }>
  ) {
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (!result.ok) {
        setMessage(result.error ?? "操作失敗");
        return;
      }
      setMessage(result.listingId ? `已刊登，樓盤 ID：${result.listingId}` : "已完成");
    });
  }

  const statusLabel: Record<string, string> = {
    pending: "待審核",
    approved: "已刊登",
    rejected: "已拒絕",
  };

  return (
    <div className="space-y-4">
      {message && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{message}</p>
      )}

      {posts.length === 0 ? (
        <p className="text-slate-600">目前沒有放盤申請。</p>
      ) : (
        <ul className="space-y-4">
          {posts.map((post) => (
            <li
              key={post.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {statusLabel[post.status] ?? post.status} ·{" "}
                    {post.type === "sale" ? "放售" : "放租"} · {post.district}
                  </p>
                  <h2 className="text-lg font-semibold text-slate-900">{post.title}</h2>
                  <p className="text-sm text-slate-600">
                    {post.estate} · {post.priceDisplay}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">
                    聯絡：{post.contactName} · {post.contactPhone}
                  </p>
                  {post.duplicateHint && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-sm text-amber-900">
                      可能重複：{post.duplicateHint}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    申請時間：{new Date(post.createdAt).toLocaleString("zh-HK")}
                    {post.reviewedAt ?
                      ` · 處理：${new Date(post.reviewedAt).toLocaleString("zh-HK")}（${post.reviewedBy ?? ""}）`
                    : null}
                  </p>
                  {post.publishedListingId && (
                    <Link
                      href={`/listings/${post.publishedListingId}`}
                      className="mt-2 inline-block text-sm text-blue-600 hover:underline"
                    >
                      查看已刊登頁面 →
                    </Link>
                  )}
                </div>
              </div>

              {post.status === "pending" && (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  <label className="block text-sm text-slate-700">
                    審核備註（選填）
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      value={noteById[post.id] ?? ""}
                      onChange={(e) =>
                        setNoteById((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      className="btn-primary"
                      onClick={() =>
                        run(() => approveListingPost(post.id, noteById[post.id]))
                      }
                    >
                      通過並刊登
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      className="btn-secondary"
                      onClick={() =>
                        run(() => rejectListingPost(post.id, noteById[post.id]))
                      }
                    >
                      拒絕
                    </button>
                  </div>
                </div>
              )}

              {post.status === "approved" && post.publishedListingId && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={pending}
                    className="btn-secondary text-red-700"
                    onClick={() =>
                      run(() => removePublishedListingPost(post.id, noteById[post.id]))
                    }
                  >
                    下架已刊登樓盤
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}