import type { SupabaseClient } from "@supabase/supabase-js";
import { formatAuditMonth } from "./dates";
import { auditLabel, type AuditType } from "./types";

export type ActivityType =
  | "audit"
  | "photo"
  | "note"
  | "report"
  | "email"
  | "property"
  | "followup";

export type ActivityEntry = {
  key: string;
  type: ActivityType;
  at: string;
  title: string;
  detail: string;
  recipient: string | null;
  pdfUrl: string | null;
  propertyId: string | null;
  propertyName: string | null;
  failed: boolean;
};

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  audit: "Audits",
  photo: "Photos",
  note: "Notes",
  report: "Reports",
  email: "Emails",
  property: "Property",
  followup: "Follow-ups",
};

type AuditRef = {
  audit_month: string;
  audit_type?: AuditType;
  title?: string | null;
  properties: { id: string; name: string } | null;
} | null;

const propId = (a: AuditRef) => a?.properties?.id ?? null;
const propName = (a: AuditRef) => a?.properties?.name ?? null;
const monthOf = (a: AuditRef) =>
  a
    ? auditLabel(
        {
          audit_type: a.audit_type ?? "monthly",
          title: a.title ?? null,
          audit_month: a.audit_month,
        },
        formatAuditMonth(a.audit_month)
      )
    : "";

/** Build the merged activity stream. Pass `propertyId` to scope it to one
 *  property; RLS already scopes everything to what the viewer may see. */
export async function fetchActivity(
  supabase: SupabaseClient,
  propertyId?: string
): Promise<ActivityEntry[]> {
  // Audit-child tables are filtered via the audit ids when scoped.
  let auditIds: string[] | null = null;
  if (propertyId) {
    const { data } = await supabase
      .from("audits")
      .select("id")
      .eq("property_id", propertyId);
    auditIds = (data ?? []).map((a: { id: string }) => a.id);
  }

  const auditSel = "audits(audit_month, audit_type, title, properties(id, name))";

  let emailsQ = supabase
    .from("email_events")
    .select(`id, recipient_email, status, created_at, reports(pdf_url), ${auditSel}`);
  if (auditIds) emailsQ = emailsQ.in("audit_id", auditIds);

  let reportsQ = supabase
    .from("reports")
    .select(`id, version, pdf_url, created_at, ${auditSel}`);
  if (auditIds) reportsQ = reportsQ.in("audit_id", auditIds);

  let auditsQ = supabase
    .from("audits")
    .select(
      "id, audit_month, audit_type, title, created_at, finished_walkthrough_at, properties(id, name)"
    );
  if (propertyId) auditsQ = auditsQ.eq("property_id", propertyId);

  let remindersQ = supabase
    .from("property_reminders")
    .select("id, note, done_at, properties(id, name)")
    .not("done_at", "is", null);
  if (propertyId) remindersQ = remindersQ.eq("property_id", propertyId);

  let photosQ = supabase
    .from("audit_photos")
    .select(`id, audit_id, created_at, ${auditSel}`);
  if (auditIds) photosQ = photosQ.in("audit_id", auditIds);

  let notesQ = supabase
    .from("audit_notes")
    .select(`id, created_at, updated_at, ${auditSel}`);
  if (auditIds) notesQ = notesQ.in("audit_id", auditIds);

  let propertiesQ = supabase
    .from("properties")
    .select("id, name, created_at, updated_at");
  propertiesQ = propertyId
    ? propertiesQ.eq("id", propertyId)
    : propertiesQ.eq("active", true);

  const [emails, reports, audits, photos, notes, properties, reminders] =
    await Promise.all([
      emailsQ.order("created_at", { ascending: false }).limit(100),
      reportsQ.order("created_at", { ascending: false }).limit(100),
      auditsQ.order("created_at", { ascending: false }).limit(100),
      photosQ.order("created_at", { ascending: false }).limit(300),
      notesQ.order("updated_at", { ascending: false }).limit(100),
      propertiesQ.limit(200),
      remindersQ.order("done_at", { ascending: false }).limit(100),
    ]);

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const entries: ActivityEntry[] = [];

  for (const e of (emails.data ?? []) as any[]) {
    entries.push({
      key: `email-${e.id}`,
      type: "email",
      at: e.created_at,
      title: "Report emailed",
      detail: [propName(e.audits), monthOf(e.audits)].filter(Boolean).join(" · "),
      recipient: e.recipient_email,
      pdfUrl: e.reports?.pdf_url ?? null,
      propertyId: propId(e.audits),
      propertyName: propName(e.audits),
      failed: e.status === "failed" || e.status === "bounced",
    });
  }

  for (const r of (reports.data ?? []) as any[]) {
    entries.push({
      key: `report-${r.id}`,
      type: "report",
      at: r.created_at,
      title: r.version > 1 ? `Report regenerated (v${r.version})` : "Report generated",
      detail: [propName(r.audits), monthOf(r.audits)].filter(Boolean).join(" · "),
      recipient: null,
      pdfUrl: r.pdf_url,
      propertyId: propId(r.audits),
      propertyName: propName(r.audits),
      failed: false,
    });
  }

  for (const a of (audits.data ?? []) as any[]) {
    const isCustom = a.audit_type === "custom";
    const label = isCustom && a.title ? a.title : formatAuditMonth(a.audit_month);
    entries.push({
      key: `audit-${a.id}`,
      type: "audit",
      at: a.created_at,
      title: isCustom ? "Custom audit started" : "Audit started",
      detail: [a.properties?.name, label].filter(Boolean).join(" · "),
      recipient: null,
      pdfUrl: null,
      propertyId: a.properties?.id ?? null,
      propertyName: a.properties?.name ?? null,
      failed: false,
    });
    if (a.finished_walkthrough_at) {
      entries.push({
        key: `walk-${a.id}`,
        type: "audit",
        at: a.finished_walkthrough_at,
        title: "Walkthrough finished",
        detail: [a.properties?.name, label].filter(Boolean).join(" · "),
        recipient: null,
        pdfUrl: null,
        propertyId: a.properties?.id ?? null,
        propertyName: a.properties?.name ?? null,
        failed: false,
      });
    }
  }

  for (const r of (reminders.data ?? []) as any[]) {
    entries.push({
      key: `followup-${r.id}`,
      type: "followup",
      at: r.done_at,
      title: "Follow-up completed",
      detail: [r.properties?.name, r.note].filter(Boolean).join(" · "),
      recipient: null,
      pdfUrl: null,
      propertyId: r.properties?.id ?? null,
      propertyName: r.properties?.name ?? null,
      failed: false,
    });
  }

  // Photos collapse into one entry per audit per day so a 12-photo walk
  // doesn't flood the feed.
  const photoGroups = new Map<string, { count: number; at: string; audits: AuditRef }>();
  for (const p of (photos.data ?? []) as any[]) {
    const day = String(p.created_at).slice(0, 10);
    const key = `${p.audit_id}-${day}`;
    const g = photoGroups.get(key);
    if (g) {
      g.count += 1;
      if (p.created_at > g.at) g.at = p.created_at;
    } else {
      photoGroups.set(key, { count: 1, at: p.created_at, audits: p.audits });
    }
  }
  for (const [key, g] of photoGroups) {
    entries.push({
      key: `photos-${key}`,
      type: "photo",
      at: g.at,
      title: `${g.count} photo${g.count === 1 ? "" : "s"} captured`,
      detail: [propName(g.audits), monthOf(g.audits)].filter(Boolean).join(" · "),
      recipient: null,
      pdfUrl: null,
      propertyId: propId(g.audits),
      propertyName: propName(g.audits),
      failed: false,
    });
  }

  for (const n of (notes.data ?? []) as any[]) {
    // Skip the row creation that happens automatically at audit start.
    if (new Date(n.updated_at).getTime() - new Date(n.created_at).getTime() < 5000) continue;
    entries.push({
      key: `note-${n.id}`,
      type: "note",
      at: n.updated_at,
      title: "Notes updated",
      detail: [propName(n.audits), monthOf(n.audits)].filter(Boolean).join(" · "),
      recipient: null,
      pdfUrl: null,
      propertyId: propId(n.audits),
      propertyName: propName(n.audits),
      failed: false,
    });
  }

  for (const p of (properties.data ?? []) as any[]) {
    entries.push({
      key: `prop-added-${p.id}`,
      type: "property",
      at: p.created_at,
      title: "Property added",
      detail: p.name,
      recipient: null,
      pdfUrl: null,
      propertyId: p.id,
      propertyName: p.name,
      failed: false,
    });
    if (new Date(p.updated_at).getTime() - new Date(p.created_at).getTime() > 60_000) {
      entries.push({
        key: `prop-updated-${p.id}`,
        type: "property",
        at: p.updated_at,
        title: "Property details updated",
        detail: p.name,
        recipient: null,
        pdfUrl: null,
        propertyId: p.id,
        propertyName: p.name,
        failed: false,
      });
    }
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */

  return entries.sort((a, b) => (a.at < b.at ? 1 : -1));
}
