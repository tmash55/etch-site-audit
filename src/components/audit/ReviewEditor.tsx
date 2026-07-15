"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatAuditMonth } from "@/lib/dates";
import {
  PHOTO_CATEGORY_LABELS,
  auditLabel,
  type Audit,
  type AuditPhoto,
  type PhotoCategory,
  type Property,
  type Report,
  type ReportCopy,
} from "@/lib/types";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EyeIcon,
  MailIcon,
  RefreshIcon,
  RotateIcon,
  SaveIcon,
} from "@/components/icons";
import AutoTextarea from "@/components/AutoTextarea";
import PhotoLightbox from "@/components/PhotoLightbox";
import ResetAuditButton from "./ResetAuditButton";
import { rotateAuditPhoto } from "@/lib/photos";

const CATEGORIES: PhotoCategory[] = [
  "looks_good",
  "needs_improvement",
  "upsell",
  "other",
];

// Sections that can be regenerated independently (mirrors the API + AI lib).
type RegenSection =
  | "executive_summary"
  | "looks_good"
  | "improvements"
  | "enhancements"
  | "email_body";

// Revealed once Google sign-in is configured (see login page note).
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true";

export default function ReviewEditor({
  audit,
  property,
  report,
  initialPhotos,
  monthlyProgress,
  embedded = false,
}: {
  audit: Audit;
  property: Property;
  report: Report;
  initialPhotos: AuditPhoto[];
  monthlyProgress: { sent: number; total: number };
  // When embedded in the combined report workspace, the page header is owned
  // by the workspace; this component renders only a compact section heading.
  embedded?: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [copy, setCopy] = useState<ReportCopy>(report.generated_copy_json!);
  const [photos, setPhotos] = useState<AuditPhoto[]>(initialPhotos);
  // Field-visit date shown on the report. It defaults to the day the audit
  // started in Central Time, but the PM can correct it when needed.
  const auditDateYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(audit.started_at));
  const [reportDate, setReportDate] = useState(
    audit.report_date ?? auditDateYmd
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [rotating, setRotating] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [gmailDraftUrl, setGmailDraftUrl] = useState<string | null>(null);
  const [gmailNeedsConnect, setGmailNeedsConnect] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [sentPreview, setSentPreview] = useState<{
    to: string;
    subject: string;
    body: string;
    pdfUrl: string;
    stubbed: boolean;
  } | null>(null);

  const isSent = audit.status === "sent" || !!sentPreview;
  // Page-load counts don't include the send that just happened.
  const wasAlreadySent = audit.status === "sent";
  const sentNow = monthlyProgress.sent + (sentPreview && !wasAlreadySent ? 1 : 0);
  const remainingNow = Math.max(0, monthlyProgress.total - sentNow);

  function patchCopy(patch: Partial<ReportCopy>) {
    setCopy((prev) => ({ ...prev, ...patch }));
  }

  async function saveReportDate(value: string) {
    setReportDate(value);
    await supabase
      .from("audits")
      .update({ report_date: value || null })
      .eq("id", audit.id);
  }

  async function saveDraft(): Promise<boolean> {
    setError(null);
    const { error: e1 } = await supabase
      .from("reports")
      .update({ generated_copy_json: copy })
      .eq("id", report.id);
    const results = await Promise.all(
      photos.map((p, i) =>
        supabase
          .from("audit_photos")
          .update({ sort_order: i, category: p.category })
          .eq("id", p.id)
      )
    );
    if (e1 || results.some((r) => r.error)) {
      setError("Saving failed. Check your connection and try again.");
      return false;
    }
    return true;
  }

  async function handleSave() {
    setBusy("save");
    const ok = await saveDraft();
    setBusy(null);
    if (ok) router.refresh();
  }

  async function handleRegenerate() {
    if (
      !confirm(
        "Regenerate the report copy from your notes and photos? Your text edits will be replaced."
      )
    )
      return;
    setBusy("regenerate");
    setError(null);
    try {
      const res = await fetch(`/api/audits/${audit.id}/generate-copy`, {
        method: "POST",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Regeneration failed.");
      }
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Regeneration failed.");
      setBusy(null);
    }
  }

  // Regenerate just one section's copy from the same notes/photos, merging the
  // result into the current draft so the PM's other edits are preserved.
  async function regenerateSection(section: RegenSection) {
    setBusy(`regen:${section}`);
    setError(null);
    try {
      const res = await fetch(`/api/audits/${audit.id}/regenerate-section`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Regeneration failed.");
      patchCopy(body.section as Partial<ReportCopy>);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Regeneration failed.");
    } finally {
      setBusy(null);
    }
  }

  async function generatePdf(): Promise<string | null> {
    const res = await fetch(`/api/audits/${audit.id}/pdf`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "PDF generation failed.");
      return null;
    }
    return body.pdfUrl as string;
  }

  async function handlePreview() {
    setBusy("preview");
    setError(null);
    setPreviewUrl(null);
    if (await saveDraft()) {
      const url = await generatePdf();
      if (url) {
        // window.open here is outside the original tap gesture (we awaited
        // saving + rendering first), so popup blockers — iOS Safari always —
        // deny it. When that happens, surface a tappable link instead.
        const win = window.open(url, "_blank", "noopener");
        if (!win) setPreviewUrl(url);
      }
    }
    setBusy(null);
  }

  // Save the current copy + a fresh PDF, then create a draft of the email in
  // the PM's own Gmail (they review & send from there).
  async function handleGmailDraft() {
    setBusy("gmail");
    setError(null);
    setGmailDraftUrl(null);
    setGmailNeedsConnect(false);
    try {
      if (!(await saveDraft())) return;
      const pdfUrl = await generatePdf();
      if (!pdfUrl) return;
      const res = await fetch(`/api/audits/${audit.id}/gmail-draft`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 && body.needsConnect) {
        setGmailNeedsConnect(true);
        return;
      }
      if (!res.ok) throw new Error(body.error || "Could not create the Gmail draft.");
      setGmailDraftUrl(body.gmailUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the Gmail draft.");
    } finally {
      setBusy(null);
    }
  }

  async function connectGmail() {
    setError(null);
    const { error: e } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: "https://www.googleapis.com/auth/gmail.compose",
        redirectTo: `${window.location.origin}/audits/${audit.id}/prepare`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
          hd: "etchoutdoor.com",
        },
      },
    });
    if (e) setError("Could not start Google sign-in. Please try again.");
  }

  async function handleApproveSend() {
    if (
      !confirm(
        `Send this report to ${property.owner_contact_name} (${property.owner_contact_email})?`
      )
    )
      return;
    setBusy("send");
    setError(null);
    try {
      if (!(await saveDraft())) return;
      const pdfUrl = await generatePdf();
      if (!pdfUrl) return;
      const res = await fetch(`/api/audits/${audit.id}/send`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Sending failed.");
      setSentPreview({ ...body.preview, stubbed: body.stubbed !== false });
      setCelebrating(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sending failed.");
    } finally {
      setBusy(null);
    }
  }

  function movePhoto(index: number, dir: -1 | 1) {
    setPhotos((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }

  function setPhotoCategory(id: string, category: PhotoCategory) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, category } : p))
    );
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

  function setPhotoCaption(id: string, caption: string) {
    setCopy((prev) => ({
      ...prev,
      photo_captions: { ...prev.photo_captions, [id]: caption },
    }));
  }

  const sectionLabel = "text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400";
  const inputClass =
    "mt-1.5 w-full rounded-[5px] border border-etch-soft p-3 text-sm leading-relaxed outline-none focus:border-etch-bright";

  return (
    <div>
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-etch-mid">
            Generated Report · v{report.version}
          </h2>
          {!isSent && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleSave}
                disabled={!!busy}
                className="flex items-center gap-1.5 rounded-full border border-etch-soft px-3 py-1.5 text-xs font-bold text-etch-mid transition-transform active:scale-[0.95] disabled:opacity-50"
              >
                {busy === "save" ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
                ) : (
                  <SaveIcon className="h-3.5 w-3.5" />
                )}
                Save
              </button>
              <ResetAuditButton
                auditId={audit.id}
                redirectTo={`/audits/${audit.id}`}
                label="Reset"
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <Link
              href={`/audits/${audit.id}`}
              className="text-sm font-semibold text-etch-mid"
            >
              ← Back to audit
            </Link>
            {!isSent && (
              <ResetAuditButton
                auditId={audit.id}
                redirectTo={`/audits/${audit.id}`}
                label="Reset"
              />
            )}
          </div>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight">
            Review Report — {property.name}
          </h1>
          <p className="text-sm text-gray-500">
            {auditLabel(audit, formatAuditMonth(audit.audit_month))} ·{" "}
            <span className="capitalize">{audit.template ?? "standard"}</span>{" "}
            template · v{report.version}
          </p>
        </>
      )}

      {sentPreview && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="flex items-center gap-1.5 font-bold text-emerald-800">
            <CheckIcon className="h-4 w-4" /> Report approved
          </p>
          <p className="mt-1 text-sm text-emerald-800">
            {sentPreview.stubbed
              ? "Email delivery is in preview mode (no provider configured yet), so nothing was actually sent. Here's what the primary contact will receive:"
              : `The report is on its way to ${sentPreview.to}:`}
          </p>
          <div className="mt-3 rounded-lg bg-surface p-3 text-sm">
            <p>
              <span className="font-semibold">To:</span> {sentPreview.to}
            </p>
            <p>
              <span className="font-semibold">Subject:</span>{" "}
              {sentPreview.subject}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-gray-700">
              {sentPreview.body}
            </p>
            <a
              href={sentPreview.pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block font-semibold text-etch-mid"
            >
              View attached PDF →
            </a>
          </div>
        </div>
      )}

      {isSent && !sentPreview && (
        <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          This report has been approved and sent.
        </div>
      )}

      {/* ---- The report, fully editable ---- */}

      <section className="mt-6">
        <label className={sectionLabel}>Audit &amp; Photos Date</label>
        <input
          type="date"
          value={reportDate}
          disabled={isSent}
          onChange={(e) => saveReportDate(e.target.value)}
          className="mt-1.5 block w-full rounded-[5px] border border-etch-soft bg-surface p-3 text-sm outline-none focus:border-etch-bright disabled:opacity-60 sm:w-auto"
        />
        <p className="mt-1 text-xs text-gray-400">
          Shown as the day the audit and photos were taken.
        </p>
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <label className={sectionLabel}>Executive Summary</label>
          <RegenButton
            loading={busy === "regen:executive_summary"}
            disabled={!!busy || isSent}
            onClick={() => regenerateSection("executive_summary")}
          />
        </div>
        <AutoTextarea
          value={copy.executive_summary}
          onChange={(e) => patchCopy({ executive_summary: e.target.value })}
          rows={3}
          className={inputClass}
        />
        <label className={`${sectionLabel} mt-3 block`}>Overall Condition</label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {(["Excellent", "Good", "Fair", "Needs Attention"] as const).map(
            (c) => (
              <button
                key={c}
                onClick={() => patchCopy({ overall_condition: c })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  copy.overall_condition === c
                    ? "bg-etch-bright text-white"
                    : "bg-etch-soft text-gray-600"
                }`}
              >
                {c}
              </button>
            )
          )}
        </div>
      </section>

      {/* Report sections — editable inline so PMs can tweak the auto-generated
          wording or add minor things without opening a separate editor. */}
      <section className="mt-6 space-y-5 rounded-2xl border border-etch-soft p-4">
        {/* What Looks Good */}
        <div>
          <div className="flex items-center gap-2">
            <input
              value={copy.looks_good.heading}
              onChange={(e) =>
                patchCopy({
                  looks_good: { ...copy.looks_good, heading: e.target.value },
                })
              }
              placeholder="What Looks Good"
              className="min-w-0 flex-1 bg-transparent text-base font-bold tracking-tight outline-none"
            />
            <RegenButton
              loading={busy === "regen:looks_good"}
              disabled={!!busy || isSent}
              onClick={() => regenerateSection("looks_good")}
            />
          </div>
          <AutoTextarea
            value={copy.looks_good.body}
            onChange={(e) =>
              patchCopy({
                looks_good: { ...copy.looks_good, body: e.target.value },
              })
            }
            rows={4}
            className={inputClass}
          />
        </div>

        {/* Opportunities for Improvement */}
        <div>
          <div className="flex items-center gap-2">
            <input
              value={copy.improvements.heading}
              onChange={(e) =>
                patchCopy({
                  improvements: {
                    ...copy.improvements,
                    heading: e.target.value,
                  },
                })
              }
              placeholder="Opportunities for Improvement"
              className="min-w-0 flex-1 bg-transparent text-base font-bold tracking-tight outline-none"
            />
            <RegenButton
              loading={busy === "regen:improvements"}
              disabled={!!busy || isSent}
              onClick={() => regenerateSection("improvements")}
            />
          </div>
          <AutoTextarea
            value={copy.improvements.body}
            onChange={(e) =>
              patchCopy({
                improvements: { ...copy.improvements, body: e.target.value },
              })
            }
            rows={4}
            className={inputClass}
          />
          <label className={`${sectionLabel} mt-3 block`}>
            Recommended Actions (one per line)
          </label>
          <AutoTextarea
            value={copy.improvements.action_items.join("\n")}
            onChange={(e) =>
              patchCopy({
                improvements: {
                  ...copy.improvements,
                  action_items: e.target.value
                    .split("\n")
                    .filter((l) => l.trim().length > 0),
                },
              })
            }
            rows={4}
            className={inputClass}
          />
        </div>

        {/* Enhancement Recommendations */}
        {copy.enhancements && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <label className={sectionLabel}>Enhancement Recommendations</label>
              <RegenButton
                loading={busy === "regen:enhancements"}
                disabled={!!busy || isSent}
                onClick={() => regenerateSection("enhancements")}
              />
            </div>
            <AutoTextarea
              value={copy.enhancements.body}
              onChange={(e) =>
                patchCopy({
                  enhancements: { ...copy.enhancements!, body: e.target.value },
                })
              }
              rows={3}
              className={inputClass}
            />
            {copy.enhancements.recommendations.map((r, i) => (
              <div
                key={i}
                className="mt-2 rounded-[5px] border border-etch-soft p-3"
              >
                <input
                  value={r.title}
                  onChange={(e) => {
                    const recs = [...copy.enhancements!.recommendations];
                    recs[i] = { ...recs[i], title: e.target.value };
                    patchCopy({
                      enhancements: {
                        ...copy.enhancements!,
                        recommendations: recs,
                      },
                    });
                  }}
                  className="w-full text-sm font-bold outline-none"
                />
                <AutoTextarea
                  value={r.description}
                  onChange={(e) => {
                    const recs = [...copy.enhancements!.recommendations];
                    recs[i] = { ...recs[i], description: e.target.value };
                    patchCopy({
                      enhancements: {
                        ...copy.enhancements!,
                        recommendations: recs,
                      },
                    });
                  }}
                  rows={2}
                  className="mt-1 w-full text-sm leading-relaxed outline-none"
                />
                <button
                  onClick={() => {
                    const recs = copy.enhancements!.recommendations.filter(
                      (_, j) => j !== i
                    );
                    patchCopy({
                      enhancements: recs.length
                        ? { ...copy.enhancements!, recommendations: recs }
                        : null,
                    });
                  }}
                  className="mt-1 text-xs font-semibold text-red-500"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Photo order & categories — controls how photos appear in the PDF */}
      <section className="mt-6">
        <button
          onClick={() => setAdvancedOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-xl border border-etch-soft px-4 py-3 text-left"
        >
          <span className="text-sm font-semibold">Photo order &amp; categories</span>
          {advancedOpen ? (
            <ChevronUpIcon className="h-4 w-4 text-gray-400" />
          ) : (
            <ChevronDownIcon className="h-4 w-4 text-gray-400" />
          )}
        </button>

        {advancedOpen && (
          <div className="mt-4 space-y-6">
            {/* Photo management: order, category, rotate */}
            <div>
              <label className={sectionLabel}>Photo Order & Categories</label>
              <div className="mt-2 space-y-3">
                {photos.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex gap-3 rounded-xl border border-etch-soft p-2.5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.thumbnail_url ?? p.storage_url}
                      alt=""
                      onClick={() => setLightbox(i)}
                      className="h-20 w-20 shrink-0 cursor-zoom-in rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <select
                        value={p.category}
                        onChange={(e) =>
                          setPhotoCategory(p.id, e.target.value as PhotoCategory)
                        }
                        className="w-full rounded-[5px] border border-etch-soft px-2 py-1.5 text-xs font-semibold"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {PHOTO_CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                      <input
                        value={
                          copy.photo_captions[p.id] ??
                          p.ai_caption ??
                          p.caption ??
                          ""
                        }
                        onChange={(e) => setPhotoCaption(p.id, e.target.value)}
                        placeholder="Caption"
                        className="mt-1.5 w-full rounded-[5px] border border-etch-soft px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex shrink-0 flex-col justify-center gap-1">
                      <button
                        onClick={() => movePhoto(i, -1)}
                        className="rounded border border-etch-soft px-2 py-1.5 text-gray-500 transition-transform active:scale-[0.92]"
                        aria-label="Move up"
                      >
                        <ChevronUpIcon />
                      </button>
                      <button
                        onClick={() => rotatePhoto(p)}
                        disabled={rotating === p.id}
                        className="rounded border border-etch-soft px-2 py-1.5 text-gray-500 transition-transform active:scale-[0.92] disabled:opacity-50"
                        aria-label="Rotate photo"
                      >
                        <RotateIcon
                          className={`h-4 w-4 ${rotating === p.id ? "animate-spin" : ""}`}
                        />
                      </button>
                      <button
                        onClick={() => movePhoto(i, 1)}
                        className="rounded border border-etch-soft px-2 py-1.5 text-gray-500 transition-transform active:scale-[0.92]"
                        aria-label="Move down"
                      >
                        <ChevronDownIcon />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Photos — quick caption editing inline */}
      <section className="mt-6">
        <label className={sectionLabel}>
          Photos & Captions (all report photos are automatically paginated)
        </label>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <div
              key={p.id}
              className="overflow-hidden rounded-xl border border-etch-soft"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.thumbnail_url ?? p.storage_url}
                alt=""
                onClick={() => setLightbox(i)}
                className="aspect-square w-full cursor-zoom-in object-cover"
              />
              <input
                value={copy.photo_captions[p.id] ?? p.ai_caption ?? p.caption ?? ""}
                onChange={(e) => setPhotoCaption(p.id, e.target.value)}
                placeholder="Caption"
                className="w-full border-t border-etch-soft px-2 py-1.5 text-xs outline-none focus:bg-etch-soft/40"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Email to the primary contact */}
      <section className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <label className={sectionLabel}>Email to Primary Contact</label>
          <RegenButton
            loading={busy === "regen:email_body"}
            disabled={!!busy || isSent}
            onClick={() => regenerateSection("email_body")}
          />
        </div>
        <AutoTextarea
          value={copy.email_body}
          onChange={(e) => patchCopy({ email_body: e.target.value })}
          rows={6}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-gray-400">
          Sends to {property.owner_contact_name} ·{" "}
          {property.owner_contact_email}
        </p>

        {/* Draft the email in the PM's own Gmail for review before sending.
            Hidden until Google sign-in is configured. */}
        {GOOGLE_ENABLED &&
          (gmailDraftUrl ? (
          <a
            href={gmailDraftUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-50 py-3 text-sm font-bold text-emerald-800 transition-transform active:scale-[0.98]"
          >
            <CheckIcon className="h-4 w-4" /> Draft saved — open Gmail to review &amp; send
          </a>
        ) : gmailNeedsConnect ? (
          <div className="mt-3 rounded-xl border border-etch-soft p-3">
            <p className="text-sm text-gray-500">
              Connect your Gmail to save a draft there. You&apos;ll sign in with
              Google once.
            </p>
            <button
              onClick={connectGmail}
              className="mt-2 w-full rounded-full border border-etch-soft py-2.5 text-sm font-bold text-etch-mid transition-transform active:scale-[0.98]"
            >
              Connect Gmail
            </button>
          </div>
        ) : (
          <button
            onClick={handleGmailDraft}
            disabled={!!busy}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-etch-soft py-3 text-sm font-bold text-etch-mid transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {busy === "gmail" ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
                Saving draft…
              </>
            ) : (
              <>
                <MailIcon className="h-4 w-4" /> Save draft to my Gmail
              </>
            )}
          </button>
          ))}
      </section>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <PhotoLightbox
        photos={photos.map((p) => ({
          url: p.storage_url,
          caption: copy.photo_captions[p.id] ?? p.ai_caption ?? p.caption,
        }))}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onNavigate={setLightbox}
      />

      {/* Spacer keeps content clear of the fixed bar below. */}
      <div className="h-28" aria-hidden />
      {/* Fixed bottom bar: sticky doesn't pin reliably on iOS Safari, and
          viewport-fit=cover + safe-bottom keeps it above the home indicator.
          One prominent send pill; utilities are circular icon buttons. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-etch-soft bg-surface/95 px-4 pt-3 backdrop-blur safe-bottom">
        {previewUrl && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => setPreviewUrl(null)}
            className="mx-auto mb-2.5 flex max-w-3xl items-center justify-center gap-2 rounded-xl bg-etch-bright/10 py-3 text-sm font-bold text-etch-deep dark:text-etch-bright transition-transform active:scale-[0.98]"
          >
            <EyeIcon className="h-4 w-4" /> PDF ready — tap to open preview
          </a>
        )}
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <button
            onClick={handleSave}
            disabled={!!busy}
            aria-label="Save Draft"
            title="Save Draft"
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 border-etch-soft text-gray-500 transition-transform active:scale-[0.94] disabled:opacity-50"
          >
            {busy === "save" ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
            ) : (
              <SaveIcon />
            )}
          </button>
          <button
            onClick={handleRegenerate}
            disabled={!!busy}
            aria-label="Regenerate"
            title="Regenerate"
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 border-etch-soft text-gray-500 transition-transform active:scale-[0.94] disabled:opacity-50"
          >
            {busy === "regenerate" ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
            ) : (
              <RefreshIcon />
            )}
          </button>
          <button
            onClick={handlePreview}
            disabled={!!busy}
            aria-label="Preview PDF"
            title="Preview PDF"
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 border-etch-soft text-gray-500 transition-transform active:scale-[0.94] disabled:opacity-50"
          >
            {busy === "preview" ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
            ) : (
              <EyeIcon />
            )}
          </button>
          <button
            onClick={handleApproveSend}
            disabled={!!busy}
            className="flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-etch-bright text-base font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {busy === "send" ? (
              "Sending…"
            ) : isSent ? (
              "Resend Report"
            ) : (
              <>
                Approve & Send <CheckIcon />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Send celebration — the "finished before the truck" moment. */}
      {celebrating && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-surface px-8 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-[32%] bg-gradient-to-br from-etch-bright to-etch-deep shadow-xl shadow-etch-bright/30 ring-8 ring-etch-bright/10">
            <CheckIcon className="h-11 w-11 text-white" />
          </span>
          <h2 className="mt-8 text-2xl font-extrabold tracking-tight">
            Report approved!
          </h2>
          <p className="mt-3 max-w-[280px] text-sm leading-relaxed text-gray-500">
            {property.name} is done — that&apos;s{" "}
            <span className="font-bold text-etch-mid">
              {sentNow} of {monthlyProgress.total}
            </span>{" "}
            for {formatAuditMonth(audit.audit_month)}.
            {remainingNow === 0
              ? " Every property is covered. Month complete."
              : ` ${remainingNow} to go.`}
          </p>
          <Link
            href="/"
            className="mt-10 w-full max-w-xs rounded-full bg-etch-deep py-4 text-base font-bold text-white transition-transform active:scale-[0.98]"
          >
            Back to Dashboard
          </Link>
          <button
            onClick={() => setCelebrating(false)}
            className="mt-4 text-sm font-semibold text-etch-mid"
          >
            View email preview
          </button>
        </div>
      )}
    </div>
  );
}

/** Small per-section "Regenerate" control used beside each report heading. */
function RegenButton({
  loading,
  disabled,
  onClick,
}: {
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title="Regenerate this section"
      className="flex shrink-0 items-center gap-1 rounded-full border border-etch-soft px-2.5 py-1 text-[11px] font-bold text-etch-mid transition-transform active:scale-[0.95] disabled:opacity-40"
    >
      {loading ? (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-etch-mid" />
      ) : (
        <RefreshIcon className="h-3 w-3" />
      )}
      Regenerate
    </button>
  );
}
