import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth, formatDate } from "@/lib/dates";
import {
  ArrowRightIcon,
  CameraIcon,
  CheckIcon,
  EditIcon,
  FileIcon,
  MapPinIcon,
} from "@/components/icons";
import PropertyList from "@/components/PropertyList";
import Collapsible from "@/components/Collapsible";
import { auditLabel, type Audit, type Property } from "@/lib/types";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();

  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: profile },
    { data: properties },
    { data: audits },
    { data: recentPhotos },
    { data: openAudits },
    { data: dueReminders },
  ] = await Promise.all([
    supabase.from("users").select("name").eq("id", user.id).single(),
    supabase
      .from("properties")
      .select("*, property_tags(tags(id, name))")
      .eq("active", true)
      .order("name"),
    supabase
      .from("audits")
      .select("*")
      .eq("audit_month", month)
      .eq("audit_type", "monthly"),
    supabase
      .from("audit_photos")
      .select("storage_url, created_at, audits(property_id)")
      .order("created_at", { ascending: false })
      .limit(400),
    // Unfinished audits across all months/types — the backbone of "Next Up".
    supabase
      .from("audits")
      .select(
        "id, status, audit_type, title, audit_month, property_id, properties(name), audit_photos(count), audit_notes(raw_text, transcript)"
      )
      .neq("status", "sent")
      .order("created_at", { ascending: false }),
    // Open follow-ups that are due (dated on/before today).
    supabase
      .from("property_reminders")
      .select("id, note, due_on, property_id, properties(name)")
      .is("done_at", null)
      .not("due_on", "is", null)
      .lte("due_on", today)
      .order("due_on"),
  ]);

  const tagsByProperty: Record<string, string[]> = Object.fromEntries(
    (properties ?? []).map((p) => [
      p.id,
      (p.property_tags ?? [])
        .map((pt: { tags: { name: string } | null }) => pt.tags?.name)
        .filter(Boolean)
        .sort(),
    ])
  );

  const auditByProperty = new Map<string, Audit>(
    (audits ?? []).map((a: Audit) => [a.property_id, a])
  );

  // Latest audit photo per property — komoot-style row thumbnails.
  const photoByProperty: Record<string, string> = {};
  for (const p of (recentPhotos ?? []) as unknown as {
    storage_url: string;
    audits: { property_id: string } | null;
  }[]) {
    const pid = p.audits?.property_id;
    if (pid && !(pid in photoByProperty)) photoByProperty[pid] = p.storage_url;
  }
  // A property cover photo, if set, overrides the latest-audit thumbnail.
  for (const p of (properties ?? []) as Property[]) {
    if (p.cover_photo_url) photoByProperty[p.id] = p.cover_photo_url;
  }

  // Scheduled "next audit" properties, pinned under Upcoming, soonest first.
  const upcoming = ((properties ?? []) as Property[])
    .filter((p) => p.next_audit_on)
    .sort((a, b) => (a.next_audit_on! < b.next_audit_on! ? -1 : 1));

  // ---- Next Up: the single most important things to act on, ranked ----
  type OpenAudit = {
    id: string;
    status: string;
    audit_type: Audit["audit_type"];
    title: string | null;
    audit_month: string;
    property_id: string;
    properties: { name: string } | null;
    audit_photos: { count: number }[];
    audit_notes: { raw_text: string | null; transcript: string | null }[];
  };
  const opens = (openAudits ?? []) as unknown as OpenAudit[];
  const auditName = (a: OpenAudit) =>
    auditLabel(
      { audit_type: a.audit_type, title: a.title, audit_month: a.audit_month },
      formatAuditMonth(a.audit_month)
    );
  const photoCount = (a: OpenAudit) => a.audit_photos?.[0]?.count ?? 0;
  const hasContent = (a: OpenAudit) =>
    photoCount(a) > 0 ||
    !!a.audit_notes?.[0]?.raw_text?.trim() ||
    !!a.audit_notes?.[0]?.transcript?.trim();

  type NextItem = {
    key: string;
    icon: "draft" | "pending" | "approved" | "scheduled" | "followup";
    propertyName: string;
    title: string;
    sub: string;
    cta: string;
    href: string;
  };
  const nextUp: NextItem[] = [];
  // 1. Draft audits that already have content — finish the walk.
  for (const a of opens.filter((a) => a.status === "draft" && hasContent(a))) {
    nextUp.push({
      key: `draft-${a.id}`,
      icon: "draft",
      propertyName: a.properties?.name ?? "Property",
      title: a.properties?.name ?? "Property",
      sub: `${auditName(a)} · ${photoCount(a)} photo${photoCount(a) === 1 ? "" : "s"}`,
      cta: "Continue",
      href: `/audits/${a.id}`,
    });
  }
  // 2. Generated/pending reports — review them.
  for (const a of opens.filter((a) => a.status === "generated")) {
    nextUp.push({
      key: `pending-${a.id}`,
      icon: "pending",
      propertyName: a.properties?.name ?? "Property",
      title: a.properties?.name ?? "Property",
      sub: `${auditName(a)} · report drafted`,
      cta: "Review",
      href: `/audits/${a.id}/review`,
    });
  }
  // 3. Approved but not sent — send them.
  for (const a of opens.filter((a) => a.status === "approved")) {
    nextUp.push({
      key: `approved-${a.id}`,
      icon: "approved",
      propertyName: a.properties?.name ?? "Property",
      title: a.properties?.name ?? "Property",
      sub: `${auditName(a)} · approved, not sent`,
      cta: "Send",
      href: `/audits/${a.id}/review`,
    });
  }
  // 4. Overdue scheduled audits.
  for (const p of upcoming.filter((p) => p.next_audit_on! < today)) {
    nextUp.push({
      key: `overdue-${p.id}`,
      icon: "scheduled",
      propertyName: p.name,
      title: p.name,
      sub: `Audit overdue · was due ${formatDate(p.next_audit_on!)}`,
      cta: "Open",
      href: `/properties/${p.id}`,
    });
  }
  // 5. Due follow-ups.
  const dueFollowUps = (dueReminders ?? []) as unknown as {
    id: string;
    note: string;
    due_on: string;
    property_id: string;
    properties: { name: string } | null;
  }[];
  for (const r of dueFollowUps) {
    nextUp.push({
      key: `followup-${r.id}`,
      icon: "followup",
      propertyName: r.properties?.name ?? "Property",
      title: r.properties?.name ?? "Property",
      sub: `Follow-up due · ${r.note}`,
      cta: "Open",
      href: `/properties/${r.property_id}?tab=notes`,
    });
  }
  const topNextUp = nextUp.slice(0, 3);

  const firstName = profile?.name?.split(" ")[0] ?? "there";

  // Month-progress ring, mirroring the Reports tab: how many of this month's
  // monthly audits are sent vs. the active property count.
  const propTotal = (properties ?? []).length;
  const sentThisMonth = (audits ?? []).filter(
    (a: Audit) => a.status === "sent"
  ).length;
  const reportsPct = propTotal ? sentThisMonth / propTotal : 0;
  const RING_C = 2 * Math.PI * 30;

  return (
    <div>
      <div className="mb-5 mt-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight">
            Hi {firstName}
          </h1>
          <p className="text-sm font-semibold text-gray-400">
            {formatAuditMonth(month)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {/* Reports progress — same sent/total ring as the Reports tab,
              compact and spanning both greeting rows. Tap to open Reports. */}
          <Link
            href="/reports"
            aria-label={`${sentThisMonth} of ${propTotal} reports completed this month`}
            className="flex items-center gap-2.5 rounded-2xl border border-etch-soft px-3 py-2 transition-transform active:scale-[0.97]"
          >
            <svg
              viewBox="0 0 72 72"
              className="h-11 w-11 shrink-0 -rotate-90"
              aria-hidden
            >
              <circle
                cx="36"
                cy="36"
                r="30"
                fill="none"
                strokeWidth="9"
                className="stroke-etch-soft"
              />
              <circle
                cx="36"
                cy="36"
                r="30"
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={RING_C}
                strokeDashoffset={RING_C * (1 - reportsPct)}
                className="stroke-etch-bright"
              />
            </svg>
            <div className="leading-tight">
              <p className="text-base font-extrabold tabular-nums">
                {sentThisMonth}
                <span className="text-gray-300"> / </span>
                {propTotal}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400">
                This Month
              </p>
            </div>
          </Link>
          <Link
            href="/audits/new"
            className="hidden shrink-0 rounded-full bg-etch-bright px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.96] sm:inline-block"
          >
            + New Audit
          </Link>
        </div>
      </div>

      {/* Next Up — the ranked "what do I do next" answer, collapsed by default */}
      {topNextUp.length > 0 && (
        <Collapsible title="Next Up" count={topNextUp.length}>
          <ul className="space-y-2">
            {topNextUp.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="flex items-center gap-3 rounded-2xl border border-etch-soft p-3 transition-transform active:scale-[0.99]"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-etch-soft text-etch-mid">
                    {item.icon === "draft" && <CameraIcon className="h-5 w-5" />}
                    {item.icon === "pending" && <FileIcon className="h-5 w-5" />}
                    {item.icon === "approved" && <CheckIcon className="h-5 w-5" />}
                    {item.icon === "scheduled" && <MapPinIcon className="h-5 w-5" />}
                    {item.icon === "followup" && <EditIcon className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{item.title}</p>
                    <p className="truncate text-sm text-gray-500">{item.sub}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-etch-bright px-3 py-1.5 text-xs font-bold text-white">
                    {item.cta}
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      {/* Upcoming — scheduled audits, collapsed by default */}
      {upcoming.length > 0 && (
        <Collapsible title="Upcoming" count={upcoming.length}>
          <ul className="space-y-2">
            {upcoming.map((p) => {
              const overdue = p.next_audit_on! < today;
              return (
                <li key={p.id}>
                  <Link
                    href={`/properties/${p.id}`}
                    className="flex items-center gap-3 rounded-2xl border border-etch-bright/40 bg-etch-bright/5 p-3 transition-transform active:scale-[0.99]"
                  >
                    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-etch-bright text-white">
                      <MapPinIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{p.name}</p>
                      {p.next_audit_note && (
                        <p className="truncate text-sm text-gray-500">
                          {p.next_audit_note}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        overdue
                          ? "bg-red-100 text-red-700"
                          : "bg-etch-bright/15 text-etch-mid"
                      }`}
                    >
                      {overdue ? "Overdue · " : ""}
                      {formatDate(p.next_audit_on!)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Collapsible>
      )}

      <div className="mt-2 border-t border-etch-soft pt-5">
        <PropertyList
          properties={(properties ?? []) as Property[]}
          auditsByProperty={Object.fromEntries(auditByProperty)}
          tagsByProperty={tagsByProperty}
          photoByProperty={photoByProperty}
        />
      </div>

      <div className="mt-8 space-y-4 pb-10 text-center">
        <Link
          href="/properties/new"
          className="inline-block rounded-full border-2 border-etch-bright px-6 py-2.5 text-sm font-bold text-etch-mid transition-transform active:scale-[0.97]"
        >
          + Add Property
        </Link>
        <div>
          <a
            href="/import"
            className="text-xs font-semibold uppercase tracking-wider text-gray-400"
          >
            Import properties from CSV
          </a>
        </div>
      </div>

    </div>
  );
}
