import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import {
  currentAuditMonth,
  formatAuditMonth,
  formatDate,
  lastAuditMonths,
  shortMonth,
} from "@/lib/dates";
import { auditNumber } from "@/lib/report/filename";
import { FileIcon } from "@/components/icons";
import type { Audit } from "@/lib/types";

type ReportRow = {
  id: string;
  audit_id: string;
  version: number;
  pdf_url: string | null;
  sent_at: string | null;
  created_at: string;
  audits: {
    audit_month: string;
    properties: { id: string; name: string } | null;
  } | null;
};

export default async function ReportsPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();
  const trendMonths = lastAuditMonths(6);

  const [
    { data },
    { count: total },
    { data: monthAudits },
    { count: pdfsThisMonth },
    { count: photosThisMonth },
    { data: trendAudits },
  ] = await Promise.all([
    supabase
      .from("reports")
      .select(
        "id, audit_id, version, pdf_url, sent_at, created_at, audits(audit_month, properties(id, name))"
      )
      .not("pdf_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("properties")
      .select("*", { count: "exact", head: true })
      .eq("active", true),
    supabase
      .from("audits")
      .select("status")
      .eq("audit_month", month)
      .eq("audit_type", "monthly"),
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
      .from("audits")
      .select("audit_month, status")
      .in("audit_month", trendMonths),
  ]);

  const reports = (data ?? []) as unknown as ReportRow[];

  const propTotal = total ?? 0;
  const sent = (monthAudits ?? []).filter(
    (a: Pick<Audit, "status">) => a.status === "sent"
  ).length;
  const ready = (monthAudits ?? []).filter(
    (a: Pick<Audit, "status">) => a.status === "approved"
  ).length;
  const remaining = propTotal - sent;
  const pct = propTotal ? sent / propTotal : 0;
  const RING_C = 2 * Math.PI * 30;

  const trend = trendMonths.map((m) => ({
    month: m,
    count: (trendAudits ?? []).filter(
      (a: { audit_month: string; status: string }) =>
        a.audit_month === m && a.status === "sent"
    ).length,
  }));
  const trendMax = Math.max(1, ...trend.map((t) => t.count));

  const statLabel =
    "text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400";
  const statNumber =
    "text-xl font-extrabold tracking-tight tabular-nums md:text-2xl";

  return (
    <div>
      <div className="mb-1 mt-2 flex items-baseline justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">Reports</h1>
        <p className="text-sm font-semibold tabular-nums text-gray-400">
          {reports.length} PDF{reports.length === 1 ? "" : "s"}
        </p>
      </div>
      <p className="mb-5 text-sm text-gray-500">
        {formatAuditMonth(month)} progress and every generated report.
      </p>

      {/* Stat band — grouped by borders, not boxes */}
      <div className="grid grid-cols-1 border-y border-etch-soft md:grid-cols-[1.6fr_1fr_1fr_1fr] md:divide-x md:divide-etch-soft">
        <div className="flex items-center gap-3.5 py-3 md:gap-4 md:py-4 md:pr-6">
          <svg
            viewBox="0 0 72 72"
            className="h-12 w-12 shrink-0 -rotate-90 md:h-16 md:w-16"
            role="img"
            aria-label={`${sent} of ${propTotal} reports sent`}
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
              {propTotal}
            </p>
            <p className="mt-0.5 text-sm text-gray-500">
              {propTotal === 0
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

      {/* Six-month trend */}
      <div className="flex items-end justify-between gap-6 border-b border-etch-soft py-4">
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

      <h2 className="mb-3 mt-6 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
        All Reports
      </h2>

      {reports.length === 0 ? (
        <div className="flex flex-col items-center border-t border-etch-soft py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-etch-bright/10 text-etch-mid">
            <FileIcon className="h-7 w-7" />
          </span>
          <p className="mt-4 font-bold">No reports yet</p>
          <p className="mt-1 max-w-[260px] text-sm text-gray-500">
            Finish an audit and generate its report — the PDF will land here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-etch-soft border-t border-etch-soft">
          {reports.map((r) => (
            <li key={r.id}>
              <a
                href={r.pdf_url!}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-4 py-3.5 transition-colors hover:bg-etch-soft/40 active:bg-etch-soft/50"
              >
                <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-etch-bright/10 text-etch-mid sm:flex">
                  <FileIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {r.audits?.properties?.name ?? "Property"}
                    {r.version > 1 && (
                      <span className="ml-2 rounded-full bg-etch-soft px-2 py-0.5 text-[10px] font-bold text-gray-500">
                        v{r.version}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-gray-500">
                    <span className="font-mono text-xs font-semibold text-etch-mid">
                      SA{auditNumber(r.audit_id)}
                    </span>
                    {" · "}
                    {r.audits ? formatAuditMonth(r.audits.audit_month) : ""}
                    {" · "}
                    {r.sent_at
                      ? `sent ${formatDate(r.sent_at)}`
                      : `created ${formatDate(r.created_at)}`}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-etch-mid">
                  View →
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {reports.length > 0 && (
        <p className="mt-6 text-center text-xs text-gray-400">
          Photos from each visit live on the audit itself — open a property,
          then the month&apos;s audit.
        </p>
      )}
    </div>
  );
}
