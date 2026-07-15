"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "./icons";

export type LightboxPhoto = { url: string; caption?: string | null };

function DownloadIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M12 3.5v11M7.5 10l4.5 4.5L16.5 10M4.5 17.5v2a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

function Chevron({ dir, className = "h-6 w-6" }: { dir: -1 | 1; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={dir === -1 ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />
    </svg>
  );
}

/** Full-screen photo viewer: swipe/arrow navigation, captions, download. */
export default function PhotoLightbox({
  photos,
  index,
  onClose,
  onNavigate,
}: {
  photos: LightboxPhoto[];
  index: number | null;
  onClose: () => void;
  onNavigate: (i: number) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = photos.length;
  const open = index !== null && index >= 0 && index < count;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index! > 0) onNavigate(index! - 1);
      if (e.key === "ArrowRight" && index! < count - 1) onNavigate(index! + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, count, onClose, onNavigate]);

  if (!open) return null;
  const photo = photos[index!];

  async function download() {
    setDownloading(true);
    try {
      const res = await fetch(photo.url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(photo.caption || "audit-photo")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 50)}.jpg`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      window.open(photo.url, "_blank", "noopener");
    } finally {
      setDownloading(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label="Photo and full caption"
      onTouchStart={(e) => (touchStartX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        touchStartX.current = null;
        if (dx > 50 && index! > 0) onNavigate(index! - 1);
        if (dx < -50 && index! < count - 1) onNavigate(index! + 1);
      }}
    >
      <div className="flex items-center justify-between px-4 pt-4">
        <p className="text-sm font-semibold tabular-nums text-white/70">
          {index! + 1} of {count}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={download}
            disabled={downloading}
            aria-label="Download photo"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-transform active:scale-[0.92] disabled:opacity-50"
          >
            {downloading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <DownloadIcon />
            )}
          </button>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-transform active:scale-[0.92]"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.caption ?? ""}
          className="max-h-full max-w-full rounded-lg object-contain"
        />
        {index! > 0 && (
          <button
            onClick={() => onNavigate(index! - 1)}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white sm:flex"
          >
            <Chevron dir={-1} />
          </button>
        )}
        {index! < count - 1 && (
          <button
            onClick={() => onNavigate(index! + 1)}
            aria-label="Next photo"
            className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white sm:flex"
          >
            <Chevron dir={1} />
          </button>
        )}
      </div>

      <p className="max-h-[30vh] min-h-[3.5rem] overflow-y-auto whitespace-pre-wrap break-words px-6 pb-6 text-center text-sm text-white/80 safe-bottom">
        {photo.caption ?? ""}
      </p>
    </div>,
    document.body
  );
}
