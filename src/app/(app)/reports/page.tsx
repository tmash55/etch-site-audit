import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { formatAuditMonth, formatDate } from "@/lib/dates";
import { auditNumber } from "@/lib/report/filename";
import { FileIcon } from "@/components/icons";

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

  const { data } = await supabase
    .from("reports")
    .select(
      "id, audit_id, version, pdf_url, sent_at, created_at, audits(audit_month, properties(id, name))"
    )
    .not("pdf_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(100);

  const reports = (data ?? []) as unknown as ReportRow[];

  return (
    <div>
      <div className="mb-1 mt-2 flex items-baseline justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">Reports</h1>
        <p className="text-sm font-semibold tabular-nums text-gray-400">
          {reports.length} PDF{reports.length === 1 ? "" : "s"}
        </p>
      </div>
      <p className="mb-5 text-sm text-gray-500">
        Every generated report, newest first.
      </p>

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
