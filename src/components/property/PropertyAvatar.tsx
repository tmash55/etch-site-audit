"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/images";
import { CameraIcon, PlusIcon, XIcon } from "@/components/icons";

/** The property's cover photo, shown as a circular profile avatar. Tap to set
 *  or change it — upload a fresh image or pick from this property's audit
 *  photos. When empty, shows a "+" to add one. */
export default function PropertyAvatar({
  propertyId,
  propertyName,
  initialUrl,
  candidates,
}: {
  propertyId: string;
  propertyName: string;
  initialUrl: string | null;
  candidates: string[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [coverUrl, setCoverUrl] = useState<string | null>(initialUrl);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const initial = propertyName.replace(/^TEST · /, "").charAt(0).toUpperCase();

  async function save(url: string | null, path: string | null) {
    setBusy(true);
    setCoverUrl(url);
    await supabase
      .from("properties")
      .update({ cover_photo_url: url, cover_photo_path: path })
      .eq("id", propertyId);
    setBusy(false);
    setSheetOpen(false);
    router.refresh();
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const blob = await compressImage(file);
      const path = `covers/${propertyId}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("audit-photos")
        .upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const {
        data: { publicUrl },
      } = supabase.storage.from("audit-photos").getPublicUrl(path);
      await save(publicUrl, path);
    } catch {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setSheetOpen(true)}
        aria-label={coverUrl ? "Change property photo" : "Add property photo"}
        className="relative h-24 w-24 transition-transform active:scale-[0.97]"
      >
        <span className="block h-24 w-24 overflow-hidden rounded-full border border-etch-soft bg-etch-soft/60">
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-3xl font-extrabold text-etch-mid">
              {initial}
            </span>
          )}
        </span>
        <span className="absolute bottom-0.5 right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-etch-bright text-white shadow-md ring-4 ring-page">
          {coverUrl ? (
            <CameraIcon className="h-4 w-4" />
          ) : (
            <PlusIcon className="h-[18px] w-[18px]" />
          )}
        </span>
      </button>

      {fileInputEl()}

      {sheetOpen && (
        <div className="fixed inset-0 z-40">
          <button
            aria-label="Close"
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface px-5 pb-2 pt-4 shadow-[0_-8px_30px_rgba(0,0,0,0.18)] safe-bottom">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-etch-soft" />
            <p className="text-base font-bold">Property photo</p>

            <button
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="mt-3 w-full rounded-full bg-etch-bright py-3 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? "Saving…" : "Upload a photo"}
            </button>

            {candidates.length > 0 && (
              <>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-gray-400">
                  Or choose from audit photos
                </p>
                <div className="mt-2 grid max-h-52 grid-cols-3 gap-2 overflow-y-auto">
                  {candidates.map((url) => (
                    <button
                      key={url}
                      onClick={() => save(url, null)}
                      disabled={busy}
                      className={`overflow-hidden rounded-xl border-2 transition-transform active:scale-[0.96] ${
                        coverUrl === url ? "border-etch-bright" : "border-transparent"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="aspect-square w-full object-cover" />
                    </button>
                  ))}
                </div>
              </>
            )}

            {coverUrl && (
              <button
                onClick={() => save(null, null)}
                disabled={busy}
                className="mt-3 flex w-full items-center justify-center gap-1.5 py-2.5 text-sm font-semibold text-red-500 disabled:opacity-60"
              >
                <XIcon className="h-4 w-4" /> Remove photo
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );

  function fileInputEl() {
    return (
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
    );
  }
}
