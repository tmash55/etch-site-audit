import Link from "next/link";
import { formatAuditMonth, formatDate } from "@/lib/dates";
import { AUDIT_STATUS_LABELS, auditLabel, type Audit, type Report } from "@/lib/types";

type AuditWithReports = Audit & { reports: Report[] };

export default function PropertyReportsPanel({
  audits,
}: {
  audits: AuditWithReports[];
}) {
  if (audits.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-gray-400">
        No audits yet. Start one from the action above.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-etch-soft">
      {audits.map((a) => {
        const latest = [...(a.reports ?? [])].sort((x, y) => y.version - x.version)[0];
        const monthLabel = formatAuditMonth(a.audit_month);
        return (
          <li key={a.id} className="flex items-center justify-between gap-3 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-semibold">{auditLabel(a, monthLabel)}</p>
              <p className="text-sm text-gray-500">
                {a.audit_type === "custom" ? `${monthLabel} · ` : ""}
                {AUDIT_STATUS_LABELS[a.status]}
                {a.sent_at ? ` · sent ${formatDate(a.sent_at)}` : ""}
              </p>
            </div>
            {latest?.pdf_url ? (
              <a
                href={latest.pdf_url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-full border border-etch-soft px-4 py-1.5 text-xs font-bold text-etch-mid transition-transform active:scale-[0.95]"
              >
                View PDF
              </a>
            ) : (
              <Link
                href={
                  a.status === "draft"
                    ? `/audits/${a.id}`
                    : `/audits/${a.id}/review`
                }
                className="shrink-0 rounded-full border border-etch-soft px-4 py-1.5 text-xs font-bold text-etch-mid transition-transform active:scale-[0.95]"
              >
                {a.status === "draft" ? "Continue" : "Open"}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
