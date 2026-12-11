"use client";

import { useState } from "react";

interface ReportListingButtonProps {
  listingId: string;
}

export function ReportListingButton({ listingId }: ReportListingButtonProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [contact, setContact] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function submit() {
    setStatus("sending");
    setMessage(null);
    try {
      const res = await fetch("/api/listing-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyListingId: listingId,
          reason,
          reporterContact: contact || undefined,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !json.success) {
        setStatus("error");
        setMessage(json.error ?? "提交失敗");
        return;
      }
      setStatus("done");
      setMessage(json.message ?? "已收到舉報");
      setReason("");
      setContact("");
    } catch {
      setStatus("error");
      setMessage("網絡錯誤");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
      >
        舉報此盤
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
            role="dialog"
            aria-labelledby="report-title"
          >
            <h2 id="report-title" className="text-lg font-semibold text-slate-900">
              舉報樓盤
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              如懷疑虛假刊登、重複放盤或違反使用條款，請簡述原因。我們會人工跟進。
            </p>

            {status === "done" ? (
              <p className="mt-4 text-sm text-green-700">{message}</p>
            ) : (
              <div className="mt-4 space-y-3">
                <label className="block text-sm text-slate-700">
                  原因 *
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={4}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    minLength={4}
                    required
                  />
                </label>
                <label className="block text-sm text-slate-700">
                  您的聯絡方式（選填）
                  <input
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </label>
                {message && status === "error" && (
                  <p className="text-sm text-red-600">{message}</p>
                )}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setOpen(false);
                  setStatus("idle");
                  setMessage(null);
                }}
              >
                關閉
              </button>
              {status !== "done" && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={status === "sending" || reason.trim().length < 4}
                  onClick={submit}
                >
                  {status === "sending" ? "提交中…" : "送出舉報"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}