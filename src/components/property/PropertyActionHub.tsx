"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { startAudit } from "@/app/(app)/properties/[id]/actions";
import type {
  Audit,
  AuditStatus,
  Property,
  PropertyVisit,
} from "@/lib/types";
import PropertyAvatar from "./PropertyAvatar";
import ResetAuditButton from "@/components/audit/ResetAuditButton";
import type { PropertyTab } from "./PropertyTabs";
import {
  EditIcon,
  EllipsisIcon,
  FileIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  PulseIcon,
  XIcon,
} from "@/components/icons";

const STATUS_BADGE: Record<AuditStatus | "none", { label: string; cls: string }> = {
  none: { label: "Not started", cls: "bg-etch-soft text-gray-500" },
  draft: { label: "In Progress", cls: "bg-amber-100 text-amber-800" },
  generated: { label: "Report Drafted", cls: "bg-etch-bright/15 text-etch-mid" },
  pending_approval: { label: "Pending Approval", cls: "bg-etch-bright/15 text-etch-mid" },
  approved: { label: "Ready to Send", cls: "bg-etch-deep/10 text-etch-deep dark:bg-etch-bright/15 dark:text-etch-bright" },
  sent: { label: "Sent", cls: "bg-emerald-100 text-emerald-800" },
  archived: { label: "Archived", cls: "bg-etch-soft text-gray-500" },
};

function primaryAction(audit: Audit | null, latestReportUrl: string | null) {
  if (!audit) return { label: "Start Audit", href: null as string | null };
  switch (audit.status) {
    case "draft":
      return { label: "Continue Walkthrough", href: `/audits/${audit.id}` };
    case "generated":
    case "pending_approval":
      return { label: "Review Report", href: `/audits/${audit.id}/review` };
    case "approved":
      return { label: "Send Report", href: `/audits/${audit.id}/review` };
    case "sent":
      return { label: "View Report", href: latestReportUrl ?? `/audits/${audit.id}/review` };
    default:
      return { label: "Open Audit", href: `/audits/${audit.id}` };
  }
}

function Elapsed({ since }: { since: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = new Date(since).getTime();
    const update = () => setSecs(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [since]);
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {mm}:{ss}
    </span>
  );
}

export default function PropertyActionHub({
  property,
  monthlyAudit,
  latestReportUrl,
  monthLabel,
  coverCandidates,
  tags,
  openFollowUps,
  activeVisit,
  onTab,
  onStartVisit,
  onEndVisit,
  onUploadDocument,
}: {
  property: Property;
  monthlyAudit: Audit | null;
  latestReportUrl: string | null;
  monthLabel: string;
  coverCandidates: string[];
  tags: string[];
  openFollowUps: number;
  activeVisit: PropertyVisit | null;
  onTab: (t: PropertyTab) => void;
  onStartVisit: () => void;
  onEndVisit: () => void;
  onUploadDocument: () => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const action = primaryAction(monthlyAudit, latestReportUrl);
  const badge = STATUS_BADGE[monthlyAudit?.status ?? "none"];
  const isExternalReport = action.href?.startsWith("http");
  const mapsHref = `https://maps.apple.com/?q=${encodeURIComponent(
    `${property.address_line_1}, ${property.city}, ${property.state} ${property.postal_code}`
  )}`;

  return (
    <div>
      {/* Top row: back + edit */}
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm font-semibold text-etch-mid">
          ← Properties
        </Link>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Property actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-etch-soft text-gray-500 transition-transform active:scale-[0.95]"
          >
            <EllipsisIcon className="h-4 w-4" />
          </button>
          {menuOpen && (
            <>
              {/* Invisible backdrop closes the menu on outside tap. */}
              <button
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-40 cursor-default"
              />
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-1.5 w-52 overflow-hidden rounded-xl border border-etch-soft bg-surface py-1 shadow-xl"
              >
                <Link
                  href={`/properties/${property.id}/edit`}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-etch-soft/60"
                >
                  <EditIcon className="h-4 w-4 text-gray-400" />
                  Edit details
                </Link>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onUploadDocument();
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-etch-soft/60"
                >
                  <FileIcon className="h-4 w-4 text-gray-400" />
                  Upload document
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Identity */}
      <div className="mt-2 flex flex-col items-center text-center">
        <PropertyAvatar
          propertyId={property.id}
          propertyName={property.name}
          initialUrl={property.cover_photo_url ?? null}
          candidates={coverCandidates}
        />
        <div className="mt-3 flex items-center gap-2">
          <h1 className="text-xl font-extrabold tracking-tight">{property.name}</h1>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
            {badge.label}
          </span>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          {property.address_line_1}, {property.city}, {property.state}{" "}
          {property.postal_code}
        </p>
        <p className="mt-0.5 text-sm font-semibold">
          {property.owner_contact_name}
        </p>
        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {tags.map((t) => (
              <span
                key={t}
                className="rounded-full bg-etch-bright/10 px-2.5 py-1 text-[11px] font-semibold text-etch-deep dark:text-etch-bright"
              >
                {t}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Active visit timer bar — tap the timer for details, End to stop */}
      {activeVisit && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-full border-2 border-etch-bright bg-etch-bright/5 px-4 py-2">
          <button
            onClick={() => onTab("overview")}
            className="flex min-w-0 items-center gap-2 text-left"
          >
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-etch-bright" />
            <span className="text-sm font-bold text-etch-mid">On site</span>
            <span className="text-lg font-extrabold tracking-tight text-etch-mid">
              <Elapsed since={activeVisit.started_at} />
            </span>
          </button>
          <button
            onClick={onEndVisit}
            className="shrink-0 rounded-full bg-etch-deep px-4 py-1.5 text-xs font-bold text-white transition-transform active:scale-[0.96]"
          >
            End Visit
          </button>
        </div>
      )}

      {/* Primary audit action */}
      <div className="mt-4">
        {action.href ? (
          isExternalReport ? (
            <a
              href={action.href}
              target="_blank"
              rel="noreferrer"
              className="block w-full rounded-full bg-etch-bright py-4 text-center text-base font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.98]"
            >
              {action.label}
            </a>
          ) : (
            <Link
              href={action.href}
              className="block w-full rounded-full bg-etch-bright py-4 text-center text-base font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.98]"
            >
              {action.label}
            </Link>
          )
        ) : (
          <form action={startAudit}>
            <input type="hidden" name="propertyId" value={property.id} />
            <input type="hidden" name="auditType" value="monthly" />
            <button
              type="submit"
              className="block w-full rounded-full bg-etch-bright py-4 text-center text-base font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.98]"
            >
              Start {monthLabel} Audit
            </button>
          </form>
        )}

        {/* Secondary options: custom audit + reset (when one is in progress) */}
        <div className="mt-2 flex items-center justify-center gap-4">
          <button
            onClick={() => setCustomOpen(true)}
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-etch-mid"
          >
            <PlusIcon className="h-3.5 w-3.5" /> Custom Audit
          </button>
          {monthlyAudit &&
            monthlyAudit.status !== "sent" &&
            monthlyAudit.status !== "archived" && (
              <ResetAuditButton auditId={monthlyAudit.id} />
            )}
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-4 grid grid-cols-5 gap-2">
        <a href={mapsHref} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-2.5 text-etch-mid transition-transform active:scale-[0.95]">
          <MapPinIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">Directions</span>
        </a>
        {property.owner_contact_phone ? (
          <a href={`tel:${property.owner_contact_phone}`} className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-2.5 text-etch-mid transition-transform active:scale-[0.95]">
            <PhoneIcon className="h-5 w-5" />
            <span className="text-[10px] font-bold">Call</span>
          </a>
        ) : (
          <span className="flex flex-col items-center gap-1 rounded-xl bg-etch-soft py-2.5 text-gray-400">
            <PhoneIcon className="h-5 w-5" />
            <span className="text-[10px] font-bold">No phone</span>
          </span>
        )}
        <a href={`mailto:${property.owner_contact_email}`} className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-2.5 text-etch-mid transition-transform active:scale-[0.95]">
          <MailIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">Email</span>
        </a>
        <button
          onClick={() => (activeVisit ? onEndVisit() : onStartVisit())}
          className={`flex flex-col items-center gap-1 rounded-xl py-2.5 transition-transform active:scale-[0.95] ${
            activeVisit ? "bg-etch-bright text-white" : "bg-etch-bright/10 text-etch-mid"
          }`}
        >
          <PulseIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">{activeVisit ? "End Visit" : "Visit"}</span>
        </button>
        <button
          onClick={() => onTab("activity")}
          className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-2.5 text-etch-mid transition-transform active:scale-[0.95]"
        >
          <PulseIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">Activity</span>
        </button>
      </div>

      {/* Open follow-ups — an actionable nudge */}
      {openFollowUps > 0 && (
        <div className="mt-3 flex justify-center">
          <button
            onClick={() => onTab("notes")}
            className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-800"
          >
            {openFollowUps} follow-up{openFollowUps > 1 ? "s" : ""} due
          </button>
        </div>
      )}

      {/* Custom audit popup */}
      {customOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Close"
            onClick={() => setCustomOpen(false)}
            className="absolute inset-0 bg-black/50"
          />
          <div className="relative w-full max-w-sm rounded-2xl bg-surface p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Custom audit</h2>
              <button
                onClick={() => setCustomOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-etch-soft"
              >
                <XIcon />
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Name a one-off audit — e.g. a storm check or irrigation review.
            </p>
            <form action={startAudit} className="mt-4">
              <input type="hidden" name="propertyId" value={property.id} />
              <input type="hidden" name="auditType" value="custom" />
              <input
                name="title"
                required
                autoFocus
                placeholder="e.g. Irrigation check, Storm damage…"
                className="w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-base outline-none focus:border-etch-bright"
              />
              <button
                type="submit"
                className="mt-3 w-full rounded-full bg-etch-deep py-3 text-sm font-bold text-white transition-transform active:scale-[0.98]"
              >
                Start Custom Audit
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
