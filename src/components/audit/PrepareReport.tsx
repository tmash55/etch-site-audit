"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/images";
import { formatAuditMonth } from "@/lib/dates";
import {
  PHOTO_CATEGORY_LABELS,
  REPORT_TEMPLATES,
  auditLabel,
  type Audit,
  type AuditNote,
  type AuditPhoto,
  type JobDetails,
  type PhotoCategory,
  type Property,
  type ReportTemplate,
} from "@/lib/types";
import PhotoLightbox from "@/components/PhotoLightbox";
import AutoTextarea from "@/components/AutoTextarea";
import {
  CheckIcon,
  ChevronDownIcon,
  SparkleIcon,
  XIcon,
} from "@/components/icons";

const GROUP_ORDER: PhotoCategory[] = [
  "looks_good",
  "needs_improvement",
  "upsell",
  "other",
];

const CATEGORY_DOT: Record<PhotoCategory, string> = {
  looks_good: "bg-emerald-500",
  needs_improvement: "bg-amber-500",
  upsell: "bg-etch-bright",
  other: "bg-gray-300",
};

export default function PrepareReport({
  audit,
  property,
  photos,
  note,
  embedded = false,
  hasReport = false,
}: {
  audit: Audit;
  property: Property;
  photos: AuditPhoto[];
  note: AuditNote | null;
  // When embedded in the combined report workspace, this component drops its
  // own page header and fixed Generate bar — the workspace owns the header and
  // generating reveals the review section in-place instead of navigating.
  embedded?: boolean;
  hasReport?: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [template, setTemplate] = useState<ReportTemplate>(
    audit.template ?? "standard"
  );
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [mapUrl, setMapUrl] = useState<string | null>(audit.job_map_url ?? null);
  const [mapBusy, setMapBusy] = useState(false);
  const mapInput = useRef<HTMLInputElement>(null);
  const [jobDetails, setJobDetails] = useState<JobDetails>(
    audit.job_details ?? {}
  );
  const jobSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const title = auditLabel(audit, formatAuditMonth(audit.audit_month));
  const hasNotes = Boolean(note?.raw_text?.trim() || note?.transcript?.trim());
  const ready = photos.length > 0 && hasNotes;

  const grouped = GROUP_ORDER.map((cat) => ({
    category: cat,
    photos: photos.filter((p) => p.category === cat),
  })).filter((g) => g.photos.length > 0);

  async function selectTemplate(value: ReportTemplate) {
    setTemplate(value);
    await supabase.from("audits").update({ template: value }).eq("id", audit.id);
  }

  // Job-packet details autosave (debounced) into audits.job_details.
  function saveJobDetails(patch: Partial<JobDetails>) {
    setJobDetails((prev) => {
      const next = { ...prev, ...patch };
      if (jobSaveTimer.current) clearTimeout(jobSaveTimer.current);
      jobSaveTimer.current = setTimeout(() => {
        supabase.from("audits").update({ job_details: next }).eq("id", audit.id);
      }, 600);
      return next;
    });
  }

  // Job-packet site map: stored in the audit-photos bucket, URL saved on the
  // audit so the PDF builder can place it on its own page.
  async function uploadMap(file: File | null) {
    if (!file) return;
    setMapBusy(true);
    setError(null);
    try {
      const blob = await compressImage(file);
      const path = `${audit.id}/map/${crypto.randomUUID()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from("audit-photos")
        .upload(path, blob, { contentType: "image/jpeg" });
      if (upErr) throw upErr;
      const {
        data: { publicUrl },
      } = supabase.storage.from("audit-photos").getPublicUrl(path);
      const { error: dbErr } = await supabase
        .from("audits")
        .update({ job_map_url: publicUrl })
        .eq("id", audit.id);
      if (dbErr) throw dbErr;
      setMapUrl(publicUrl);
    } catch (e) {
      console.error("Map upload failed", e);
      setError("Couldn't upload the site map. Check your connection and retry.");
    } finally {
      setMapBusy(false);
    }
  }

  async function removeMap() {
    setMapBusy(true);
    try {
      await supabase
        .from("audits")
        .update({ job_map_url: null })
        .eq("id", audit.id);
      setMapUrl(null);
    } catch (e) {
      console.error("Map remove failed", e);
    } finally {
      setMapBusy(false);
    }
  }

  async function generateReport() {
    setError(null);
    if (photos.length === 0) {
      setError("Add at least one photo before generating the report.");
      return;
    }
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
      if (embedded) {
        // Re-fetch server data so the review section appears below; the
        // workspace scrolls to it once the new report is rendered.
        router.refresh();
        setGenerating(false);
      } else {
        router.push(`/audits/${audit.id}/review`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Report generation failed.");
      setGenerating(false);
    }
  }

  return (
    <div>
      {!embedded && (
        <>
          <Link
            href={`/audits/${audit.id}`}
            className="text-sm font-semibold text-etch-mid"
          >
            ← Back to Walk Mode
          </Link>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight">
            Prepare Report
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {title} · {property.name}
          </p>
        </>
      )}

      {/* Readiness summary */}
      <div className="mt-5 rounded-2xl border border-etch-soft p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Readiness
        </p>
        <ul className="mt-3 space-y-2">
          <ReadyRow
            done={photos.length > 0}
            label={
              photos.length > 0
                ? `${photos.length} photo${photos.length > 1 ? "s" : ""} captured`
                : "No photos yet"
            }
          />
          <ReadyRow
            done={hasNotes}
            label={hasNotes ? "Notes captured" : "No notes yet"}
          />
        </ul>
        {!ready && (
          <Link
            href={`/audits/${audit.id}`}
            className="mt-3 inline-block text-sm font-semibold text-etch-mid"
          >
            ← Go back and add what&apos;s missing
          </Link>
        )}
      </div>

      {/* Photos grouped by category */}
      {grouped.length > 0 && (
        <section className="mt-6 space-y-5">
          {grouped.map((group) => (
            <div key={group.category}>
              <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${CATEGORY_DOT[group.category]}`}
                  aria-hidden
                />
                {PHOTO_CATEGORY_LABELS[group.category]} ({group.photos.length})
              </h2>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {group.photos.map((photo) => {
                  const idx = photos.findIndex((p) => p.id === photo.id);
                  return (
                    <button
                      key={photo.id}
                      onClick={() => setLightbox(idx)}
                      aria-label={
                        photo.caption
                          ? `View photo and full caption: ${photo.caption}`
                          : "View audit photo"
                      }
                      className="group relative aspect-square overflow-hidden rounded-xl border border-etch-soft text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-etch-bright focus-visible:ring-offset-2"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.thumbnail_url ?? photo.storage_url}
                        alt={photo.caption ?? "Audit photo"}
                        className="h-full w-full object-cover"
                      />
                      {photo.caption && (
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-3 text-left text-[10px] font-medium leading-snug text-white transition-colors group-hover:inset-0 group-hover:flex group-hover:items-end group-hover:bg-black/75 group-hover:bg-none group-hover:p-2 group-hover:text-xs group-focus-visible:inset-0 group-focus-visible:flex group-focus-visible:items-end group-focus-visible:bg-black/75 group-focus-visible:bg-none group-focus-visible:p-2 group-focus-visible:text-xs">
                          <span className="block truncate group-hover:max-h-full group-hover:overflow-y-auto group-hover:whitespace-normal group-hover:text-clip group-focus-visible:max-h-full group-focus-visible:overflow-y-auto group-focus-visible:whitespace-normal group-focus-visible:text-clip">
                            {photo.caption}
                          </span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Notes & transcript */}
      {hasNotes && (
        <section className="mt-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
            Notes
          </h2>
          {note?.transcript && (
            <div className="mt-2 rounded-xl bg-etch-soft/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                Voice Transcript
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">
                {note.transcript}
              </p>
            </div>
          )}
          {note?.raw_text?.trim() && (
            <p className="mt-2 whitespace-pre-wrap rounded-xl border border-etch-soft p-3 text-sm">
              {note.raw_text}
            </p>
          )}
        </section>
      )}

      {/* Template picker */}
      <section className="mt-6">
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

      {/* Job packet: crew/job fields that feed the packet PDF. */}
      {template === "job_packet" && (
        <section className="mt-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
            Job Packet Details
          </h2>
          <p className="mt-1 text-xs text-gray-400">
            These appear on the packet. Leave any blank to print a fill-in line
            for the crew.
          </p>

          <label className="mt-3 block text-xs font-semibold text-gray-500">
            Scope of Work — client conversations &amp; expectations
          </label>
          <AutoTextarea
            value={jobDetails.scope_of_work ?? ""}
            onChange={(e) => saveJobDetails({ scope_of_work: e.target.value })}
            rows={4}
            placeholder="What the client wants done and why…"
            className="mt-1 w-full rounded-[5px] border border-etch-soft bg-surface p-3 text-base outline-none focus:border-etch-bright"
          />

          <div className="mt-3 grid grid-cols-2 gap-3">
            <JobField
              label="Crew Size"
              value={jobDetails.crew_size ?? ""}
              placeholder="e.g. 2"
              onChange={(v) => saveJobDetails({ crew_size: v })}
            />
            <JobField
              label="Estimated Budget"
              value={jobDetails.estimated_budget ?? ""}
              placeholder="e.g. $4,500"
              onChange={(v) => saveJobDetails({ estimated_budget: v })}
            />
            <JobField
              label="Budgeted Hours"
              value={jobDetails.budgeted_hours ?? ""}
              placeholder="e.g. 18 man hours on site"
              onChange={(v) => saveJobDetails({ budgeted_hours: v })}
            />
            <JobField
              label="Tentative Duration"
              value={jobDetails.tentative_duration ?? ""}
              placeholder="e.g. 1.5 days"
              onChange={(v) => saveJobDetails({ tentative_duration: v })}
            />
            <JobField
              label="Sales Rep"
              value={jobDetails.sales_rep_name ?? ""}
              placeholder="Name"
              onChange={(v) => saveJobDetails({ sales_rep_name: v })}
            />
            <JobField
              label="Sales Rep Phone"
              value={jobDetails.sales_rep_phone ?? ""}
              placeholder="Phone #"
              onChange={(v) => saveJobDetails({ sales_rep_phone: v })}
            />
          </div>
        </section>
      )}

      {/* Job packet: optional site map upload (renders on its own packet page) */}
      {template === "job_packet" && (
        <section className="mt-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
            Site Map
          </h2>
          <input
            ref={mapInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              uploadMap(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          {mapUrl ? (
            <div className="mt-2 overflow-hidden rounded-xl border border-etch-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mapUrl} alt="Site map" className="max-h-64 w-full object-contain bg-etch-soft/30" />
              <div className="flex items-center justify-between gap-2 border-t border-etch-soft p-2">
                <button
                  onClick={() => mapInput.current?.click()}
                  disabled={mapBusy}
                  className="text-xs font-bold text-etch-mid disabled:opacity-50"
                >
                  {mapBusy ? "Uploading…" : "Replace"}
                </button>
                <button
                  onClick={removeMap}
                  disabled={mapBusy}
                  className="text-xs font-bold text-red-500 disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => mapInput.current?.click()}
              disabled={mapBusy}
              className="mt-2 flex w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-etch-soft py-8 text-sm font-semibold text-gray-400 disabled:opacity-50"
            >
              {mapBusy ? "Uploading…" : "Upload an aerial / site map (optional)"}
            </button>
          )}
        </section>
      )}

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

      {embedded ? (
        // Inline generate button: this sits between the inputs and the
        // generated report on the combined workspace page.
        <button
          onClick={generateReport}
          disabled={generating || !ready}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-etch-deep py-4 text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {generating ? (
            "Writing your report…"
          ) : (
            <>
              <SparkleIcon /> {hasReport ? "Regenerate Report" : "Generate Report"}
            </>
          )}
        </button>
      ) : (
        <>
          <div className="h-28" aria-hidden />
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-etch-soft bg-surface/95 px-4 pt-3 backdrop-blur safe-bottom">
            <button
              onClick={generateReport}
              disabled={generating || !ready}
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
        </>
      )}
    </div>
  );
}

function ReadyRow({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full ${
          done ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"
        }`}
      >
        {done ? <CheckIcon className="h-3.5 w-3.5" /> : <XIcon />}
      </span>
      <span className={done ? "" : "text-gray-500"}>{label}</span>
    </li>
  );
}

function JobField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-gray-500">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-base outline-none focus:border-etch-bright"
      />
    </label>
  );
}
