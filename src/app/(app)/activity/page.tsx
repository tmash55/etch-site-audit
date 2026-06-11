import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { formatAuditMonth, formatDate, formatTime } from "@/lib/dates";
import { MailIcon, FileIcon } from "@/components/icons";

type EmailEvent = {
  id: string;
  recipient_email: string;
  subject: string | null;
  status: string;
  created_at: string;
  reports: { pdf_url: string | null } | null;
  audits: {
    audit_month: string;
    properties: { name: string } | null;
  } | null;
};

type ReportEvent = {
  id: string;
  version: number;
  pdf_url: string | null;
  created_at: string;
  audits: {
    audit_month: string;
    properties: { name: string } | null;
  } | null;
};

type Entry = {
  key: string;
  kind: "email" | "pdf";
  at: string;
  title: string;
  detail: string;
  pdfUrl: string | null;
  pending: boolean;
};

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return formatDate(iso);
}

export default async function ActivityPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const [{ data: emailData }, { data: reportData }] = await Promise.all([
    supabase
      .from("email_events")
      .select(
        "id, recipient_email, subject, status, created_at, reports(pdf_url), audits(audit_month, properties(name))"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("reports")
      .select(
        "id, version, pdf_url, created_at, audits(audit_month, properties(name))"
      )
      .not("pdf_url", "is", null)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const emails = (emailData ?? []) as unknown as EmailEvent[];
  const pdfs = (reportData ?? []) as unknown as ReportEvent[];

  const entries: Entry[] = [
    ...emails.map((e): Entry => {
      const property = e.audits?.properties?.name ?? "a property";
      return {
        key: `email-${e.id}`,
        kind: "email",
        at: e.created_at,
        title: `Report emailed to ${e.recipient_email}`,
        detail: `${property} · ${e.subject ?? "Site audit report"}`,
        pdfUrl: e.reports?.pdf_url ?? null,
        pending: e.status === "queued",
      };
    }),
    ...pdfs.map((r): Entry => {
      const property = r.audits?.properties?.name ?? "a property";
      const month = r.audits ? formatAuditMonth(r.audits.audit_month) : "";
      return {
        key: `pdf-${r.id}`,
        kind: "pdf",
        at: r.created_at,
        title: `PDF generated for ${property}`,
        detail: `${month}${r.version > 1 ? ` · version ${r.version}` : ""}`,
        pdfUrl: r.pdf_url,
        pending: false,
      };
    }),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));

  const days: { label: string; items: Entry[] }[] = [];
  for (const entry of entries) {
    const label = dayLabel(entry.at);
    const last = days[days.length - 1];
    if (last && last.label === label) last.items.push(entry);
    else days.push({ label, items: [entry] });
  }

  return (
    <div>
      <h1 className="mb-1 mt-2 text-2xl font-extrabold tracking-tight">
        Activity
      </h1>
      <p className="mb-6 text-sm text-gray-500">
        Every report generated and every email sent, as it happened.
      </p>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center border-t border-etch-soft py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-etch-bright/10 text-etch-mid">
            <MailIcon className="h-7 w-7" />
          </span>
          <p className="mt-4 font-bold">Nothing logged yet</p>
          <p className="mt-1 max-w-[260px] text-sm text-gray-500">
            Generate and send your first report — every step shows up here.
          </p>
        </div>
      ) : (
        days.map(({ label, items }) => (
          <section key={label} className="mb-2">
            <h2 className="pb-2 pt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
              {label}
            </h2>
            <ol className="relative ml-4 border-l border-etch-soft">
              {items.map((entry) => (
                <li key={entry.key} className="relative pb-5 pl-6">
                  <span
                    className={`absolute -left-[13px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-white ${
                      entry.kind === "email"
                        ? "bg-etch-bright text-white"
                        : "bg-etch-soft text-gray-500"
                    }`}
                  >
                    {entry.kind === "email" ? (
                      <MailIcon className="h-3.5 w-3.5" />
                    ) : (
                      <FileIcon className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-semibold">
                      {entry.title}
                    </p>
                    <p className="shrink-0 text-xs font-medium tabular-nums text-gray-400">
                      {formatTime(entry.at)}
                    </p>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-gray-500">
                    {entry.detail}
                  </p>
                  <div className="mt-1 flex items-center gap-3">
                    {entry.pending && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Logged — delivery pending provider
                      </span>
                    )}
                    {entry.pdfUrl && (
                      <a
                        href={entry.pdfUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-etch-mid"
                      >
                        View document →
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}
