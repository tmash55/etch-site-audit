import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import {
  currentAuditMonth,
  formatAuditMonth,
  formatDate,
  lastAuditMonths,
  shortMonth,
} from "@/lib/dates";
import { MapPinIcon } from "@/components/icons";
import PropertyList from "@/components/PropertyList";
import type { Audit, Property } from "@/lib/types";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();
  const trendMonths = lastAuditMonths(6);

  const [
    { data: profile },
    { data: properties },
    { data: audits },
    { data: trendAudits },
    { count: pdfsThisMonth },
    { count: photosThisMonth },
    { data: recentPhotos },
  ] = await Promise.all([
    supabase.from("users").select("name").eq("id", user.id).single(),
    supabase
      .from("properties")
      .select("*, property_tags(tags(id, name))")
      .eq("active", true)
      .order("name"),
    supabase.from("audits").select("*").eq("audit_month", month),
    supabase
      .from("audits")
      .select("audit_month, status")
      .in("audit_month", trendMonths),
    supabase
      .from("reports")
      .select("*", { count: "exact", head: true })
      .not("pdf_url", "is", null)
      .gte("created_at", month),
    supabase
      .from("audit_photos")
      .select("*", { count: "exact", head: true })
      .gte("created_at", month),
    supabase
      .from("audit_photos")
      .select("storage_url, created_at, audits(property_id)")
      .order("created_at", { ascending: false })
      .limit(400),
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
  const total = properties?.length ?? 0;
  const sent = (audits ?? []).filter((a: Audit) => a.status === "sent").length;
  const ready = (audits ?? []).filter(
    (a: Audit) => a.status === "approved"
  ).length;
  const remaining = total - sent;
  const pct = total ? sent / total : 0;

  const trend = trendMonths.map((m) => ({
    month: m,
    count: (trendAudits ?? []).filter(
      (a: { audit_month: string; status: string }) =>
        a.audit_month === m && a.status === "sent"
    ).length,
  }));
  const trendMax = Math.max(1, ...trend.map((t) => t.count));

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
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = ((properties ?? []) as Property[])
    .filter((p) => p.next_audit_on)
    .sort((a, b) => (a.next_audit_on! < b.next_audit_on! ? -1 : 1));

  const firstName = profile?.name?.split(" ")[0] ?? "there";
  const RING_C = 2 * Math.PI * 30;

  const statLabel =
    "text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400";
  const statNumber =
    "text-xl font-extrabold tracking-tight tabular-nums md:text-2xl";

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
        <Link
          href="/audits/new"
          className="hidden shrink-0 rounded-full bg-etch-bright px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-etch-bright/25 transition-transform active:scale-[0.96] sm:inline-block"
        >
          + New Audit
        </Link>
      </div>

      {/* Upcoming — scheduled audits pinned at the top */}
      {upcoming.length > 0 && (
        <div className="mb-5">
          <h2 className="mb-2 flex items-baseline gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Upcoming
            <span className="font-semibold text-gray-300">{upcoming.length}</span>
          </h2>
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
        </div>
      )}

      {/* Stat band — grouped by borders, not boxes */}
      <div className="grid grid-cols-1 border-y border-etch-soft md:grid-cols-[1.6fr_1fr_1fr_1fr] md:divide-x md:divide-etch-soft">
        <div className="flex items-center gap-3.5 py-3 md:gap-4 md:py-4 md:pr-6">
          <svg
            viewBox="0 0 72 72"
            className="h-12 w-12 shrink-0 -rotate-90 md:h-16 md:w-16"
            role="img"
            aria-label={`${sent} of ${total} reports sent`}
          >
            <circle cx="36" cy="36" r="30" fill="none" strokeWidth="9" className="stroke-etch-soft" />
            <circle
              cx="36" cy="36" r="30" fill="none" strokeWidth="9" strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C * (1 - pct)}
              className="stroke-etch-bright transition-all duration-700"
            />
          </svg>
          <div className="min-w-0">
            <p className="text-2xl font-extrabold tracking-tight tabular-nums md:text-3xl">
              {sent}
              <span className="text-gray-300"> / </span>
              {total}
            </p>
            <p className="mt-0.5 text-sm text-gray-500">
              {total === 0
                ? "no properties yet"
                : remaining === 0
                  ? "month complete — every report is out"
                  : `reports sent · ${remaining} to go`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-etch-soft border-t border-etch-soft md:contents">
          <div className="py-2.5 md:py-4 md:px-6">
            <p className={statLabel}>
              Ready<span className="hidden md:inline"> to Send</span>
            </p>
            <p className={`${statNumber} mt-0.5 md:mt-1`}>{ready}</p>
          </div>
          <div className="py-2.5 pl-4 md:py-4 md:px-6">
            <p className={statLabel}>
              PDFs<span className="hidden md:inline"> This Month</span>
            </p>
            <p className={`${statNumber} mt-0.5 md:mt-1`}>{pdfsThisMonth ?? 0}</p>
          </div>
          <div className="py-2.5 pl-4 md:py-4 md:px-6">
            <p className={statLabel}>
              Photos<span className="hidden md:inline"> Captured</span>
            </p>
            <p className={`${statNumber} mt-0.5 md:mt-1`}>{photosThisMonth ?? 0}</p>
          </div>
        </div>
      </div>

      {/* Six-month trend — manager view, desktop only */}
      <div className="hidden items-end justify-between gap-6 border-b border-etch-soft py-4 md:flex">
        <div className="min-w-0">
          <p className={statLabel}>Reports Sent — Last 6 Months</p>
          <p className="mt-1 hidden text-sm text-gray-500 sm:block">
            {(() => {
              const n = trend.reduce((s, t) => s + t.count, 0);
              return `${n} client report${n === 1 ? "" : "s"} delivered since ${shortMonth(trendMonths[0])}.`;
            })()}
          </p>
        </div>
        <div className="flex shrink-0 items-end gap-2.5 sm:gap-3.5">
          {trend.map((t, i) => (
            <div key={t.month} className="flex w-7 flex-col items-center gap-1 sm:w-9">
              <span className="text-[10px] font-semibold tabular-nums text-gray-400">
                {t.count}
              </span>
              <div className="flex h-14 w-full items-end">
                <div
                  className={`rise-bar w-full rounded-t-sm ${
                    t.month === month ? "bg-etch-bright" : "bg-etch-deep/15"
                  }`}
                  style={{
                    height: `${Math.max(6, (t.count / trendMax) * 100)}%`,
                    animationDelay: `${i * 70}ms`,
                  }}
                />
              </div>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide ${
                  t.month === month ? "text-etch-mid" : "text-gray-400"
                }`}
              >
                {shortMonth(t.month)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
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
