"use client";

import { useState } from "react";
import { ListingPhoto } from "@/components/ListingPhoto";

interface ListingImageGalleryProps {
  images: string[];
  alt: string;
  sourceId?: string;
}

export function ListingImageGallery({ images, alt, sourceId }: ListingImageGalleryProps) {
  const validImages = images.filter(Boolean);
  const [activeIndex, setActiveIndex] = useState(0);

  if (validImages.length === 0) return null;

  const activeImage = validImages[activeIndex];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
        <ListingPhoto
          src={activeImage}
          alt={`${alt} - 圖片 ${activeIndex + 1}`}
          sourceId={sourceId}
          fill
          className="object-cover"
          sizes="(max-width: 1024px) 100vw, 50vw"
          priority
        />
        {validImages.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded bg-black/60 px-2 py-1 text-xs font-medium text-white">
            {activeIndex + 1}/{validImages.length}
          </span>
        )}
      </div>

      {validImages.length > 1 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {validImages.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`查看圖片 ${index + 1}`}
              aria-current={index === activeIndex}
              className={`relative aspect-square overflow-hidden rounded-lg border-2 transition ${
                index === activeIndex
                  ? "border-slate-900"
                  : "border-transparent opacity-80 hover:opacity-100"
              }`}
            >
              <ListingPhoto
                src={url}
                alt=""
                sourceId={sourceId}
                fill
                className="object-cover"
                sizes="80px"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
