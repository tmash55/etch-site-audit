"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/images";
import { rotateAuditPhoto } from "@/lib/photos";
import { formatAuditMonth } from "@/lib/dates";
import {
  PHOTO_CATEGORY_LABELS,
  REPORT_TEMPLATES,
  type Audit,
  type AuditNote,
  type AuditPhoto,
  type PhotoCategory,
  type Property,
  type ReportTemplate,
} from "@/lib/types";
import VoiceRecorder from "./VoiceRecorder";
import AutoTextarea from "@/components/AutoTextarea";
import PhotoLightbox from "@/components/PhotoLightbox";
import {
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  PhotoIcon,
  RotateIcon,
  SparkleIcon,
  XIcon,
} from "@/components/icons";

const CATEGORIES: PhotoCategory[] = [
  "looks_good",
  "needs_improvement",
  "upsell",
  "other",
];

const CATEGORY_CHIP: Record<PhotoCategory, string> = {
  looks_good: "bg-emerald-600",
  needs_improvement: "bg-amber-500",
  upsell: "bg-etch-bright",
  other: "bg-gray-400",
};

export default function AuditCapture({
  audit,
  property,
  initialPhotos,
  initialNote,
}: {
  audit: Audit;
  property: Property;
  initialPhotos: AuditPhoto[];
  initialNote: AuditNote;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [photos, setPhotos] = useState<AuditPhoto[]>(initialPhotos);
  const [note, setNote] = useState<AuditNote>(initialNote);
  const [template, setTemplate] = useState<ReportTemplate>(
    audit.template ?? "standard"
  );
  const [uploading, setUploading] = useState(0);
  const [rotating, setRotating] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- photos ----

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    setUploading((n) => n + list.length);
    await Promise.all(
      list.map(async (file) => {
        try {
          const blob = await compressImage(file);
          const path = `${audit.id}/${crypto.randomUUID()}.jpg`;
          const { error: upErr } = await supabase.storage
            .from("audit-photos")
            .upload(path, blob, { contentType: "image/jpeg" });
          if (upErr) throw upErr;
          const {
            data: { publicUrl },
          } = supabase.storage.from("audit-photos").getPublicUrl(path);
          const { data: row, error: insErr } = await supabase
            .from("audit_photos")
            .insert({
              audit_id: audit.id,
              storage_path: path,
              storage_url: publicUrl,
              category: "other",
              sort_order: photos.length,
            })
            .select("*")
            .single();
          if (insErr) throw insErr;
          setPhotos((prev) => [...prev, row as AuditPhoto]);
        } catch (e) {
          console.error(e);
          setError("A photo failed to upload. Check your connection and retry.");
        } finally {
          setUploading((n) => n - 1);
        }
      })
    );
  }

  async function setCategory(photo: AuditPhoto, category: PhotoCategory) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, category } : p))
    );
    await supabase
      .from("audit_photos")
      .update({ category })
      .eq("id", photo.id);
  }

  async function setCaption(photo: AuditPhoto, caption: string) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, caption } : p))
    );
    await supabase
      .from("audit_photos")
      .update({ caption: caption || null })
      .eq("id", photo.id);
  }

  async function deletePhoto(photo: AuditPhoto) {
    setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    await supabase.from("audit_photos").delete().eq("id", photo.id);
    await supabase.storage.from("audit-photos").remove([photo.storage_path]);
  }

  async function rotatePhoto(photo: AuditPhoto) {
    setRotating(photo.id);
    setError(null);
    try {
      const updated = await rotateAuditPhoto(supabase, photo);
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, ...updated } : p))
      );
    } catch {
      setError("Could not rotate the photo. Check your connection and retry.");
    } finally {
      setRotating(null);
    }
  }

  // ---- notes ----

  function saveNotes(patch: Partial<AuditNote>) {
    setNote((prev) => ({ ...prev, ...patch }));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await supabase
        .from("audit_notes")
        .update(patch)
        .eq("id", initialNote.id);
    }, 700);
  }

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  async function selectTemplate(value: ReportTemplate) {
    setTemplate(value);
    await supabase.from("audits").update({ template: value }).eq("id", audit.id);
  }

  function handleTranscript(transcript: string, audioUrl: string | null) {
    const combined = note.transcript
      ? `${note.transcript}\n\n${transcript}`
      : transcript;
    saveNotes({ transcript: combined, audio_url: audioUrl ?? note.audio_url });
  }

  // ---- generate ----

  async function generateReport() {
    setError(null);
    if (photos.length === 0) {
      setError("Add at least one photo before generating the report.");
      return;
    }
    const hasNotes = (note.raw_text?.trim() || note.transcript?.trim());
    if (!hasNotes) {
      setError("Add a voice note or typed notes so the report has substance.");
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch(`/api/audits/${audit.id}/generate-copy`, {
        method: "POST",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Report generation failed.");
      }
      router.push(`/audits/${audit.id}/review`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Report generation failed.");
      setGenerating(false);
    }
  }

  const categorized = photos.filter((p) => p.category !== "other").length;
  const hasNotes = Boolean(note.raw_text?.trim() || note.transcript?.trim());
  const readyChip = (done: boolean) =>
    `flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
      done ? "bg-emerald-100 text-emerald-800" : "bg-etch-soft text-gray-500"
    }`;

  return (
    <div>
      <Link
        href={`/properties/${property.id}`}
        className="text-sm font-semibold text-etch-mid"
      >
        ← {property.name}
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">
        {formatAuditMonth(audit.audit_month)} Audit
      </h1>

      {/* What's left before the report can be generated */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={readyChip(photos.length > 0)}>
          {photos.length > 0 ? <CheckIcon className="h-3.5 w-3.5" /> : null}
          {photos.length > 0
            ? `${photos.length} photo${photos.length > 1 ? "s" : ""}`
            : "Photos needed"}
        </span>
        <span className={readyChip(hasNotes)}>
          {hasNotes ? <CheckIcon className="h-3.5 w-3.5" /> : null}
          {hasNotes ? "Notes added" : "Notes needed"}
        </span>
        {photos.length > 0 && hasNotes && (
          <span className="flex items-center gap-1.5 rounded-full bg-etch-bright/10 px-3 py-1.5 text-xs font-semibold text-etch-deep dark:text-etch-bright">
            Ready to generate
          </span>
        )}
      </div>

      {/* Photos */}
      <section className="mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Photos ({photos.length})
        </h2>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            onClick={() => cameraInput.current?.click()}
            className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl bg-etch-bright text-sm font-semibold text-white transition-transform active:scale-[0.97]"
          >
            <CameraIcon className="h-7 w-7" /> Take Photo
          </button>
          <button
            onClick={() => libraryInput.current?.click()}
            className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-etch-bright text-sm font-semibold text-etch-mid transition-transform active:scale-[0.97]"
          >
            <PhotoIcon className="h-7 w-7" /> Photo Library
          </button>
        </div>
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={libraryInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {uploading > 0 && (
          <p className="mt-3 text-sm font-medium text-etch-mid">
            Uploading {uploading} photo{uploading > 1 ? "s" : ""}…
          </p>
        )}

        <div className="mt-4 space-y-4">
          {photos.map((photo, photoIndex) => (
            <div
              key={photo.id}
              className="overflow-hidden rounded-2xl border border-etch-soft"
            >
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.storage_url}
                  alt={photo.caption ?? "Audit photo"}
                  onClick={() => setLightbox(photoIndex)}
                  className="aspect-[4/3] w-full cursor-zoom-in object-cover"
                />
                <div className="absolute right-2.5 top-2.5 flex gap-1.5">
                  <button
                    onClick={() => rotatePhoto(photo)}
                    disabled={rotating === photo.id}
                    aria-label="Rotate photo"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform active:scale-[0.9] disabled:opacity-60"
                  >
                    <RotateIcon
                      className={`h-4 w-4 ${rotating === photo.id ? "animate-spin" : ""}`}
                    />
                  </button>
                  <button
                    onClick={() => deletePhoto(photo)}
                    aria-label="Delete photo"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-transform active:scale-[0.9]"
                  >
                    <XIcon />
                  </button>
                </div>
              </div>
              <div className="p-3">
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategory(photo, c)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        photo.category === c
                          ? `${CATEGORY_CHIP[c]} text-white`
                          : "bg-etch-soft text-gray-600"
                      }`}
                    >
                      {PHOTO_CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Caption (optional)"
                  defaultValue={photo.caption ?? ""}
                  onBlur={(e) => setCaption(photo, e.target.value.trim())}
                  className="mt-2 w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2 text-sm outline-none focus:border-etch-bright"
                />
              </div>
            </div>
          ))}
        </div>
        {photos.length > 0 && categorized < photos.length && (
          <p className="mt-3 text-xs text-gray-400">
            Tip: tag photos as Looks Good / Needs Improvement / Enhancement so
            they land in the right report section.
          </p>
        )}
      </section>

      {/* Notes */}
      <section className="mt-8">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Notes
        </h2>

        <VoiceRecorder auditId={audit.id} onTranscript={handleTranscript} />

        {note.transcript && (
          <div className="mt-3 rounded-xl bg-etch-soft/60 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
              Voice Transcript
            </p>
            <AutoTextarea
              value={note.transcript}
              onChange={(e) => saveNotes({ transcript: e.target.value })}
              rows={5}
              className="mt-1 w-full bg-transparent text-sm outline-none"
            />
          </div>
        )}

        <AutoTextarea
          placeholder="Type additional notes — what looks good, what needs attention, enhancement ideas…"
          value={note.raw_text ?? ""}
          onChange={(e) => saveNotes({ raw_text: e.target.value })}
          rows={5}
          className="mt-3 w-full rounded-xl border border-etch-soft p-3 text-base outline-none focus:border-etch-bright"
        />
      </section>

      {/* Template — picked after the walk, once the PM knows what the
          report needs to carry. */}
      <section className="mt-8">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Report Template
        </h2>
        <div className="relative mt-3">
          <select
            value={template}
            onChange={(e) => selectTemplate(e.target.value as ReportTemplate)}
            className="w-full appearance-none rounded-[5px] border border-etch-soft bg-surface px-4 py-3.5 pr-10 text-base font-semibold outline-none focus:border-etch-bright"
          >
            {REPORT_TEMPLATES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        </div>
        <p className="mt-1.5 text-xs text-gray-400">
          {REPORT_TEMPLATES.find((t) => t.value === template)?.description}
        </p>
      </section>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <PhotoLightbox
        photos={photos.map((p) => ({ url: p.storage_url, caption: p.caption }))}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={setLightbox}
      />

      {/* Spacer keeps content clear of the fixed bar below. */}
      <div className="h-28" aria-hidden />
      {/* Fixed bottom bar: sticky doesn't pin reliably on iOS Safari, and
          viewport-fit=cover + safe-bottom keeps it above the home indicator. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-etch-soft bg-surface/95 px-4 pt-3 backdrop-blur safe-bottom">
        <button
          onClick={generateReport}
          disabled={generating || uploading > 0}
          className="mx-auto flex w-full max-w-3xl items-center justify-center gap-2 rounded-full bg-etch-deep py-4 text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {generating ? (
            "Writing your report…"
          ) : (
            <>
              <SparkleIcon /> Generate Report
            </>
          )}
        </button>
      </div>
    </div>
  );
}
