import Link from "next/link";
import { formatAuditMonth, formatDate } from "@/lib/dates";
import {
  AUDIT_STATUS_LABELS,
  DOCUMENT_TYPE_LABELS,
  auditLabel,
  type Audit,
  type PropertyDocument,
  type Report,
} from "@/lib/types";
import { FileIcon, PlusIcon, TrashIcon } from "@/components/icons";

type AuditWithReports = Audit & { reports: Report[] };

export default function PropertyReportsPanel({
  audits,
  documents,
  onUpload,
  onDeleteDocument,
}: {
  audits: AuditWithReports[];
  documents: PropertyDocument[];
  onUpload: () => void;
  onDeleteDocument: (id: string) => void;
}) {
  return (
    <div className="space-y-8">
      {/* Documents — uploaded files connected to this property. */}
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
            Documents
          </h2>
          <button
            onClick={onUpload}
            className="flex items-center gap-1.5 rounded-full bg-etch-bright/10 px-3 py-1.5 text-xs font-bold text-etch-mid transition-transform active:scale-[0.96]"
          >
            <PlusIcon className="h-3.5 w-3.5" /> Upload
          </button>
        </div>

        {documents.length === 0 ? (
          <button
            onClick={onUpload}
            className="mt-3 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-etch-soft py-8 text-center text-gray-400 transition-colors active:bg-etch-soft/40"
          >
            <FileIcon className="h-7 w-7" />
            <span className="text-sm font-semibold">
              Upload contracts, proposals & more
            </span>
          </button>
        ) : (
          <ul className="mt-3 divide-y divide-etch-soft">
            {documents.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-etch-bright/10 text-etch-mid">
                  <FileIcon className="h-5 w-5" />
                </span>
                <a
                  href={d.storage_url}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1"
                >
                  <p className="truncate font-semibold">{d.title}</p>
                  <p className="truncate text-sm text-gray-500">
                    {DOCUMENT_TYPE_LABELS[d.doc_type] ?? "Other"} ·{" "}
                    {formatDate(d.created_at)}
                  </p>
                </a>
                <button
                  onClick={() => {
                    if (confirm(`Delete "${d.title}"? This can't be undone.`)) {
                      onDeleteDocument(d.id);
                    }
                  }}
                  aria-label={`Delete ${d.title}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Reports — generated audit PDFs and in-progress audits. */}
      <section>
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Reports
        </h2>
        {audits.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">
            No audits yet. Start one from the action above.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-etch-soft">
            {audits.map((a) => {
              const latest = [...(a.reports ?? [])].sort(
                (x, y) => y.version - x.version
              )[0];
              const monthLabel = formatAuditMonth(a.audit_month);
              return (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {auditLabel(a, monthLabel)}
                    </p>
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
        )}
      </section>
    </div>
  );
}
