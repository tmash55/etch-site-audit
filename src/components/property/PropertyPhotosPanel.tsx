"use client";

import { useMemo, useState } from "react";
import PhotoLightbox from "@/components/PhotoLightbox";
import { PHOTO_CATEGORY_LABELS, type PhotoCategory } from "@/lib/types";
import { formatDate } from "@/lib/dates";

export type PropertyPhoto = {
  id: string;
  storage_url: string;
  category: PhotoCategory;
  caption: string | null;
  created_at: string;
};

const FILTERS: { key: PhotoCategory | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "looks_good", label: "Looks Good" },
  { key: "needs_improvement", label: "Needs Improvement" },
  { key: "upsell", label: "Enhancement" },
  { key: "other", label: "Other" },
];

const CAT_DOT: Record<PhotoCategory, string> = {
  looks_good: "bg-emerald-500",
  needs_improvement: "bg-amber-500",
  upsell: "bg-etch-bright",
  other: "bg-gray-400",
};

export default function PropertyPhotosPanel({ photos }: { photos: PropertyPhoto[] }) {
  const [filter, setFilter] = useState<PhotoCategory | "all">("all");
  const [lightbox, setLightbox] = useState<number | null>(null);

  const shown = useMemo(
    () => (filter === "all" ? photos : photos.filter((p) => p.category === filter)),
    [photos, filter]
  );

  if (photos.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-gray-400">
        No photos captured for this property yet.
      </p>
    );
  }

  return (
    <div>
      <div className="-mx-4 mb-3 overflow-x-auto px-4">
        <div className="flex w-max gap-1.5">
          {FILTERS.map((f) => {
            const count = f.key === "all" ? photos.length : photos.filter((p) => p.category === f.key).length;
            if (count === 0 && f.key !== "all") return null;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === f.key ? "bg-etch-deep text-white" : "bg-etch-soft text-gray-600"
                }`}
              >
                {f.label} <span className="tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {shown.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setLightbox(i)}
            className="group relative aspect-square overflow-hidden rounded-xl"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.storage_url} alt={p.caption ?? ""} loading="lazy" className="h-full w-full object-cover" />
            <span className={`absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-black/30 ${CAT_DOT[p.category]}`} />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[9px] font-semibold text-white">
              {formatDate(p.created_at)}
            </span>
          </button>
        ))}
      </div>

      <PhotoLightbox
        photos={shown.map((p) => ({
          url: p.storage_url,
          caption: p.caption ?? PHOTO_CATEGORY_LABELS[p.category],
        }))}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={setLightbox}
      />
    </div>
  );
}
