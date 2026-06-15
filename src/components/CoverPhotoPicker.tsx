"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/images";
import { CameraIcon, XIcon } from "@/components/icons";

/** Property cover photo: shown as the dashboard thumbnail and on the PDF
 *  cover. Pick from existing audit photos or upload a fresh one. */
export default function CoverPhotoPicker({
  propertyId,
  initialUrl,
  candidates,
}: {
  propertyId: string;
  initialUrl: string | null;
  candidates: string[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [coverUrl, setCoverUrl] = useState<string | null>(initialUrl);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function save(url: string | null, path: string | null) {
    setBusy(true);
    setCoverUrl(url);
    await supabase
      .from("properties")
      .update({ cover_photo_url: url, cover_photo_path: path })
      .eq("id", propertyId);
    setBusy(false);
    setPicking(false);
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
    <section className="mt-6">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
        Cover Photo
      </h2>

      <div className="mt-2 overflow-hidden rounded-2xl border border-etch-soft">
        {coverUrl ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt="Property cover"
              className="aspect-[16/9] w-full object-cover"
            />
            <button
              onClick={() => save(null, null)}
              disabled={busy}
              aria-label="Remove cover photo"
              className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform active:scale-[0.9] disabled:opacity-60"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-1 bg-etch-soft/50 text-gray-400">
            <CameraIcon className="h-7 w-7" />
            <p className="text-xs font-semibold">No cover photo set</p>
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-2">
        {candidates.length > 0 && (
          <button
            onClick={() => setPicking((v) => !v)}
            className="flex-1 rounded-full border-2 border-etch-bright py-2.5 text-sm font-bold text-etch-mid transition-transform active:scale-[0.97]"
          >
            Choose from Photos
          </button>
        )}
        <button
          onClick={() => fileInput.current?.click()}
          disabled={busy}
          className="flex-1 rounded-full bg-etch-bright py-2.5 text-sm font-bold text-white transition-transform active:scale-[0.97] disabled:opacity-60"
        >
          {busy ? "Saving…" : "Upload"}
        </button>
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
      </div>

      {picking && candidates.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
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
      )}
    </section>
  );
}
