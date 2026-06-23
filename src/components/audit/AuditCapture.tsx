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
  auditLabel,
  type Audit,
  type AuditNote,
  type AuditPhoto,
  type PhotoCategory,
  type Property,
} from "@/lib/types";
import VoiceRecorder from "./VoiceRecorder";
import ResetAuditButton from "./ResetAuditButton";
import AutoTextarea from "@/components/AutoTextarea";
import PhotoLightbox from "@/components/PhotoLightbox";
import {
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  EditIcon,
  EyeIcon,
  PhotoIcon,
  RotateIcon,
  TrashIcon,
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

const CATEGORY_DOT: Record<PhotoCategory, string> = {
  looks_good: "bg-emerald-500",
  needs_improvement: "bg-amber-500",
  upsell: "bg-etch-bright",
  other: "bg-gray-300",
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
  const [uploading, setUploading] = useState(0);
  const [rotating, setRotating] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(
    Boolean(initialNote.raw_text?.trim() || initialNote.transcript?.trim())
  );
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditTitle, setAuditTitle] = useState<string | null>(audit.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Best-effort location of the property, captured once and reused per photo.
  const geo = useRef<{ lat: number; lng: number } | null>(null);

  const defaultTitle = `${formatAuditMonth(audit.audit_month)} Site Audit`;
  const title = auditLabel({ ...audit, title: auditTitle }, formatAuditMonth(audit.audit_month));
  const editing = photos.find((p) => p.id === editingId) ?? null;

  // The audit title defaults to the month name but a PM can rename it (e.g. a
  // storm check). Clearing it / matching the default reverts to the default.
  async function saveTitle() {
    const trimmed = titleDraft.trim();
    const next = !trimmed || trimmed === defaultTitle ? null : trimmed;
    setEditingTitle(false);
    setAuditTitle(next);
    await supabase.from("audits").update({ title: next }).eq("id", audit.id);
  }

  // Ask for location once on mount; if denied we simply save photos without it.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geo.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      },
      () => {},
      { timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  // ---- photos ----

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files);
    setUploading((n) => n + list.length);
    const inserted: AuditPhoto[] = [];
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
              latitude: geo.current?.lat ?? null,
              longitude: geo.current?.lng ?? null,
              taken_at: new Date().toISOString(),
            })
            .select("*")
            .single();
          if (insErr) throw insErr;
          inserted.push(row as AuditPhoto);
          setPhotos((prev) => [...prev, row as AuditPhoto]);
        } catch (e) {
          console.error(e);
          setError("A photo failed to upload. Check your connection and retry.");
        } finally {
          setUploading((n) => n - 1);
        }
      })
    );
    // Prompt the PM to tag the photo they just took — pick a category and add a
    // caption — instead of leaving it as an untagged "other".
    if (inserted.length > 0) {
      setEditingId(inserted[0].id);
    }
  }

  async function setCategory(photo: AuditPhoto, category: PhotoCategory) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, category } : p))
    );
    await supabase.from("audit_photos").update({ category }).eq("id", photo.id);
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
    setEditingId(null);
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
      await supabase.from("audit_notes").update(patch).eq("id", initialNote.id);
    }, 700);
  }

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  function handleTranscript(transcript: string, audioUrl: string | null) {
    setNotesOpen(true);
    const combined = note.transcript
      ? `${note.transcript}\n\n${transcript}`
      : transcript;
    saveNotes({ transcript: combined, audio_url: audioUrl ?? note.audio_url });
  }

  function openNotes() {
    setNotesOpen(true);
    queueMicrotask(() => {
      notesRef.current?.focus();
      notesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  // ---- finish ----

  async function finishWalkthrough() {
    setError(null);
    if (photos.length === 0) {
      setError("Add at least one photo before finishing the walkthrough.");
      return;
    }
    setFinishing(true);
    // Flush any pending note edit so nothing is lost on navigation.
    if (saveTimer.current) clearTimeout(saveTimer.current);
    try {
      await supabase
        .from("audit_notes")
        .update({
          raw_text: note.raw_text,
          transcript: note.transcript,
          audio_url: note.audio_url,
        })
        .eq("id", initialNote.id);
      await supabase
        .from("audits")
        .update({ finished_walkthrough_at: new Date().toISOString() })
        .eq("id", audit.id);
      router.push(`/audits/${audit.id}/prepare`);
    } catch {
      setError("Could not finish the walkthrough. Check your connection.");
      setFinishing(false);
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
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/properties/${property.id}`}
          className="text-sm font-semibold text-etch-mid"
        >
          ← {property.name}
        </Link>
        <ResetAuditButton auditId={audit.id} reload label="Reset" />
      </div>
      {editingTitle ? (
        <input
          autoFocus
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          placeholder={defaultTitle}
          className="mt-2 w-full rounded-[5px] border border-etch-soft bg-surface px-2.5 py-1.5 text-xl font-extrabold tracking-tight outline-none focus:border-etch-bright"
        />
      ) : (
        <button
          onClick={() => {
            setTitleDraft(auditTitle ?? defaultTitle);
            setEditingTitle(true);
          }}
          aria-label="Edit audit title"
          className="mt-2 flex items-center gap-2 text-left"
        >
          <h1 className="text-xl font-extrabold tracking-tight">{title}</h1>
          <EditIcon className="h-4 w-4 shrink-0 text-gray-400" />
        </button>
      )}

      {/* Readiness at a glance */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={readyChip(photos.length > 0)}>
          {photos.length > 0 ? <CheckIcon className="h-3.5 w-3.5" /> : null}
          {photos.length > 0
            ? `${photos.length} photo${photos.length > 1 ? "s" : ""}`
            : "Photos needed"}
        </span>
        <span className={readyChip(hasNotes)}>
          {hasNotes ? <CheckIcon className="h-3.5 w-3.5" /> : null}
          {hasNotes ? "Notes added" : "Notes optional"}
        </span>
        {photos.length > 0 && categorized < photos.length && (
          <span className="flex items-center gap-1.5 rounded-full bg-etch-soft px-3 py-1.5 text-xs font-semibold text-gray-500">
            {photos.length - categorized} untagged
          </span>
        )}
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

      {/* Photo grid — tap a tile to tag it */}
      <section className="mt-5">
        {photos.length === 0 ? (
          <button
            onClick={() => cameraInput.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-etch-soft py-12 text-center text-gray-400"
          >
            <CameraIcon className="h-9 w-9" />
            <span className="text-sm font-semibold">
              Tap to start capturing the walk
            </span>
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <button
                key={photo.id}
                onClick={() => setEditingId(photo.id)}
                className="relative aspect-square overflow-hidden rounded-xl border border-etch-soft"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.thumbnail_url ?? photo.storage_url}
                  alt={photo.caption ?? "Audit photo"}
                  className="h-full w-full object-cover"
                />
                <span
                  className={`absolute left-1.5 top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white/80 ${CATEGORY_DOT[photo.category]}`}
                  aria-hidden
                />
                {photo.caption && (
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-3 text-left text-[10px] font-medium text-white">
                    {photo.caption}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {uploading > 0 && (
          <p className="mt-3 text-sm font-medium text-etch-mid">
            Uploading {uploading} photo{uploading > 1 ? "s" : ""}…
          </p>
        )}
      </section>

      {/* Notes — collapsed by default; the walk is about photos first */}
      <section className="mt-6">
        <button
          onClick={() => setNotesOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-xl border border-etch-soft px-4 py-3 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <EditIcon className="h-4 w-4 text-gray-400" />
            Notes
            {hasNotes && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                added
              </span>
            )}
          </span>
          <ChevronDownIcon
            className={`h-4 w-4 text-gray-400 transition-transform ${notesOpen ? "rotate-180" : ""}`}
          />
        </button>

        {notesOpen && (
          <div className="mt-3">
            {note.transcript && (
              <div className="mb-3 rounded-xl bg-etch-soft/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                  Voice Transcript
                </p>
                <AutoTextarea
                  value={note.transcript}
                  onChange={(e) => saveNotes({ transcript: e.target.value })}
                  rows={4}
                  className="mt-1 w-full bg-transparent text-sm outline-none"
                />
              </div>
            )}
            <AutoTextarea
              inputRef={notesRef}
              placeholder="What looks good, what needs attention, enhancement ideas…"
              value={note.raw_text ?? ""}
              onChange={(e) => saveNotes({ raw_text: e.target.value })}
              rows={4}
              className="w-full rounded-xl border border-etch-soft p-3 text-base outline-none focus:border-etch-bright"
            />
          </div>
        )}
      </section>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Per-photo editor sheet */}
      {editing && (
        <div className="fixed inset-0 z-40">
          <button
            aria-label="Close"
            onClick={() => setEditingId(null)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface px-5 pb-2 pt-4 shadow-[0_-8px_30px_rgba(0,0,0,0.18)] safe-bottom">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-etch-soft" />
            <div className="relative overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={editing.storage_url}
                alt={editing.caption ?? "Audit photo"}
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute right-2.5 top-2.5 flex gap-1.5">
                <button
                  onClick={() =>
                    setLightbox(photos.findIndex((p) => p.id === editing.id))
                  }
                  aria-label="View full photo"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm active:scale-[0.9]"
                >
                  <EyeIcon className="h-4 w-4" />
                </button>
                <button
                  onClick={() => rotatePhoto(editing)}
                  disabled={rotating === editing.id}
                  aria-label="Rotate photo"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm active:scale-[0.9] disabled:opacity-60"
                >
                  <RotateIcon
                    className={`h-4 w-4 ${rotating === editing.id ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>

            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-gray-400">
              How does this look?
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(editing, c)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    editing.category === c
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
              defaultValue={editing.caption ?? ""}
              onBlur={(e) => setCaption(editing, e.target.value.trim())}
              className="mt-3 w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-base outline-none focus:border-etch-bright"
            />
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => deletePhoto(editing)}
                aria-label="Delete photo"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-red-200 text-red-600 active:scale-[0.95]"
              >
                <TrashIcon className="h-5 w-5" />
              </button>
              <button
                onClick={() => setEditingId(null)}
                className="flex-1 rounded-full bg-etch-deep py-3 text-sm font-bold text-white active:scale-[0.98]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <PhotoLightbox
        photos={photos.map((p) => ({ url: p.storage_url, caption: p.caption }))}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={setLightbox}
      />

      {/* Spacer keeps content clear of the fixed rail below. */}
      <div className="h-36" aria-hidden />

      {/* Sticky capture rail — the core of Walk Mode. Fixed (not sticky) so it
          pins reliably on iOS Safari; safe-bottom clears the home indicator. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-etch-soft bg-surface/95 px-4 pb-1 pt-2 backdrop-blur safe-bottom">
        <div className="mx-auto max-w-3xl">
          <div className="grid grid-cols-4 gap-2">
            <RailButton
              label="Camera"
              onClick={() => cameraInput.current?.click()}
              primary
            >
              <CameraIcon className="h-6 w-6" />
            </RailButton>
            <RailButton
              label="Upload"
              onClick={() => libraryInput.current?.click()}
            >
              <PhotoIcon className="h-6 w-6" />
            </RailButton>
            <div className="flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold text-gray-500">
              <VoiceRecorder
                auditId={audit.id}
                onTranscript={handleTranscript}
                compact
              />
              <span>Voice</span>
            </div>
            <RailButton label="Note" onClick={openNotes}>
              <EditIcon className="h-6 w-6" />
            </RailButton>
          </div>
          <button
            onClick={finishWalkthrough}
            disabled={finishing || uploading > 0}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-etch-deep py-3.5 text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {finishing ? (
              "Finishing…"
            ) : (
              <>
                <CheckIcon className="h-5 w-5" /> Finish Walkthrough
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function RailButton({
  label,
  onClick,
  children,
  primary = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition-transform active:scale-[0.95] ${
        primary ? "bg-etch-bright text-white" : "text-gray-500"
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
