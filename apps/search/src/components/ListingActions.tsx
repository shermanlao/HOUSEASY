"use client";

import { useEffect, useState } from "react";

interface ListingActionsProps {
  listingId: string;
  detailUrl: string;
  shareTitle: string;
  sourceId?: string;
}

export function ListingActions({
  listingId,
  detailUrl,
  shareTitle,
  sourceId,
}: ListingActionsProps) {
  const showOriginalSite =
    sourceId !== "houseasy_user" && /^https?:\/\//i.test(detailUrl);
  const [favorite, setFavorite] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("favoriteListings");
    if (!stored) return;
    try {
      const ids = JSON.parse(stored) as string[];
      setFavorite(ids.includes(listingId));
    } catch {
      // ignore invalid storage
    }
  }, [listingId]);

  function toggleFavorite() {
    const stored = localStorage.getItem("favoriteListings");
    const ids = stored ? (JSON.parse(stored) as string[]) : [];
    const next = favorite
      ? ids.filter((id) => id !== listingId)
      : [...ids, listingId];
    localStorage.setItem("favoriteListings", JSON.stringify(next));
    setFavorite(!favorite);
  }

  async function copyLink() {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function shareWhatsapp() {
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(
      `${shareTitle} ${window.location.href}`
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={toggleFavorite}
        aria-label="收藏樓盤"
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
      >
        {favorite ? "♥" : "♡"}
      </button>
      <button
        type="button"
        onClick={() => setShowShare((value) => !value)}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
      >
        分享
      </button>
      {showOriginalSite && (
        <a
          href={detailUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-primary px-4 py-2"
        >
          原站 ↗
        </a>
      )}

      {showShare && (
        <div className="absolute right-0 top-12 z-10 min-w-40 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <button
            type="button"
            onClick={copyLink}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
          >
            {copied ? "已複製" : "複製連結"}
          </button>
          <button
            type="button"
            onClick={shareWhatsapp}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
          >
            WhatsApp 分享
          </button>
        </div>
      )}
    </div>
  );
}
