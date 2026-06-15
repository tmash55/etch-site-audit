"use client";

import { useState } from "react";
import Link from "next/link";
import { startAudit } from "@/app/(app)/properties/[id]/actions";
import type { Audit, AuditStatus, Property } from "@/lib/types";
import {
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  PulseIcon,
} from "@/components/icons";

type Tab = "overview" | "notes" | "photos" | "reports" | "activity";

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

export default function PropertyActionHub({
  property,
  monthlyAudit,
  latestReportUrl,
  monthLabel,
  tags,
  nextAuditOn,
  openFollowUps,
  activeVisit,
  onTab,
  onStartVisit,
}: {
  property: Property;
  monthlyAudit: Audit | null;
  latestReportUrl: string | null;
  monthLabel: string;
  tags: string[];
  nextAuditOn: string | null;
  openFollowUps: number;
  activeVisit: boolean;
  onTab: (t: Tab) => void;
  onStartVisit: () => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const action = primaryAction(monthlyAudit, latestReportUrl);
  const badge = STATUS_BADGE[monthlyAudit?.status ?? "none"];
  const isExternalReport = action.href?.startsWith("http");
  const mapsHref = `https://maps.apple.com/?q=${encodeURIComponent(
    `${property.address_line_1}, ${property.city}, ${property.state} ${property.postal_code}`
  )}`;

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-etch-mid">
        ← Properties
      </Link>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight">{property.name}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {property.address_line_1}, {property.city}, {property.state} {property.postal_code}
          </p>
        </div>
        <span className={`mt-1 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>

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

        {/* Custom audit secondary option */}
        <button
          onClick={() => setCustomOpen((v) => !v)}
          className="mt-2 flex w-full items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-etch-mid"
        >
          <PlusIcon className="h-3.5 w-3.5" /> Custom Audit
        </button>
        {customOpen && (
          <form action={startAudit} className="mt-2 flex gap-2">
            <input type="hidden" name="propertyId" value={property.id} />
            <input type="hidden" name="auditType" value="custom" />
            <input
              name="title"
              required
              placeholder="e.g. Irrigation check, Storm damage…"
              className="min-w-0 flex-1 rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-etch-deep px-5 py-2.5 text-sm font-bold text-white transition-transform active:scale-[0.96]"
            >
              Start
            </button>
          </form>
        )}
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
          onClick={onStartVisit}
          className={`flex flex-col items-center gap-1 rounded-xl py-2.5 transition-transform active:scale-[0.95] ${
            activeVisit ? "bg-etch-bright text-white" : "bg-etch-bright/10 text-etch-mid"
          }`}
        >
          <PulseIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">{activeVisit ? "On Site" : "Visit"}</span>
        </button>
        <button
          onClick={() => onTab("activity")}
          className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-2.5 text-etch-mid transition-transform active:scale-[0.95]"
        >
          <PulseIcon className="h-5 w-5" />
          <span className="text-[10px] font-bold">Activity</span>
        </button>
      </div>

      {/* Context strip */}
      {(tags.length > 0 || nextAuditOn || openFollowUps > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {tags.map((t) => (
            <span key={t} className="rounded-full bg-etch-bright/10 px-2.5 py-1 text-[11px] font-semibold text-etch-deep dark:text-etch-bright">
              {t}
            </span>
          ))}
          {nextAuditOn && (
            <button onClick={() => onTab("overview")} className="rounded-full border border-etch-soft px-2.5 py-1 text-[11px] font-semibold text-gray-500">
              Scheduled {nextAuditOn}
            </button>
          )}
          {openFollowUps > 0 && (
            <button onClick={() => onTab("notes")} className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
              {openFollowUps} follow-up{openFollowUps > 1 ? "s" : ""} due
            </button>
          )}
        </div>
      )}
    </div>
  );
}
