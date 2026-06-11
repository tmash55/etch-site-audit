import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth, formatDate } from "@/lib/dates";
import {
  AUDIT_STATUS_LABELS,
  REPORT_TEMPLATES,
  type Audit,
  type Report,
} from "@/lib/types";
import { startAudit } from "./actions";
import PropertyMeta from "@/components/PropertyMeta";

export default async function PropertyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: property } = await supabase
    .from("properties")
    .select("*")
    .eq("id", id)
    .single();
  if (!property) notFound();

  const [{ data: audits }, { data: propertyTags }, { data: allTags }] =
    await Promise.all([
      supabase
        .from("audits")
        .select("*, reports(*)")
        .eq("property_id", id)
        .order("audit_month", { ascending: false }),
      supabase
        .from("property_tags")
        .select("tags(id, name)")
        .eq("property_id", id),
      supabase.from("tags").select("id, name").order("name"),
    ]);

  const tags = (propertyTags ?? [])
    .map((pt) => pt.tags as unknown as { id: string; name: string })
    .filter(Boolean);

  const month = currentAuditMonth();
  const currentAudit = (audits ?? []).find(
    (a: Audit) => a.audit_month === month
  );
  const history = (audits ?? []).filter(
    (a: Audit) => a.audit_month !== month
  );

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-etch-mid">
        ← Properties
      </Link>

      <div className="mt-3">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight">
            {property.name}
          </h1>
          <Link
            href={`/properties/${property.id}/edit`}
            className="mt-1 shrink-0 rounded-full border border-etch-soft px-4 py-1.5 text-xs font-bold text-gray-600 transition-transform active:scale-[0.95]"
          >
            Edit
          </Link>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          {property.address_line_1}
          {property.address_line_2 ? `, ${property.address_line_2}` : ""},{" "}
          {property.city}, {property.state} {property.postal_code}
        </p>
        <p className="mt-2 text-sm text-gray-500">
          Owner: <span className="text-etch-ink">{property.owner_contact_name}</span>{" "}
          · {property.owner_contact_email}
        </p>
      </div>

      <PropertyMeta
        propertyId={property.id}
        initialTags={tags}
        allTags={allTags ?? []}
        initialNotes={property.notes}
      />

      <div className="mt-6 rounded-xl border border-etch-soft p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          {formatAuditMonth(month)}
        </p>
        {currentAudit ? (
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="font-semibold">
              {AUDIT_STATUS_LABELS[currentAudit.status as Audit["status"]]}
            </p>
            <Link
              href={
                currentAudit.status === "draft"
                  ? `/audits/${currentAudit.id}`
                  : `/audits/${currentAudit.id}/review`
              }
              className="rounded-full bg-etch-bright px-5 py-2.5 text-sm font-semibold text-white"
            >
              {currentAudit.status === "draft"
                ? "Continue Audit"
                : currentAudit.status === "sent"
                  ? "View Report"
                  : "Review Report"}
            </Link>
          </div>
        ) : (
          <form action={startAudit} className="mt-3">
            <input type="hidden" name="propertyId" value={property.id} />
            <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
              Report Template
            </p>
            <div className="space-y-2">
              {REPORT_TEMPLATES.map((t, i) => (
                <label
                  key={t.value}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-etch-soft p-3 transition-colors has-checked:border-etch-bright has-checked:bg-etch-bright/5"
                >
                  <input
                    type="radio"
                    name="template"
                    value={t.value}
                    defaultChecked={i === 0}
                    className="mt-1 h-4 w-4 accent-etch-bright"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{t.label}</span>
                    <span className="block text-xs leading-relaxed text-gray-500">
                      {t.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <button
              type="submit"
              className="mt-3 w-full rounded-full bg-etch-bright py-3 text-base font-semibold text-white transition-transform active:scale-[0.98]"
            >
              Start {formatAuditMonth(month)} Audit
            </button>
          </form>
        )}
      </div>

      <div className="mt-8">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Audit History
        </h2>
        {history.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">
            No previous audits yet.
          </p>
        ) : (
          <ul className="divide-y divide-etch-soft">
            {history.map((a: Audit & { reports: Report[] }) => {
              const latestReport = [...(a.reports ?? [])].sort(
                (x, y) => y.version - x.version
              )[0];
              return (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-semibold">
                      {formatAuditMonth(a.audit_month)}
                    </p>
                    <p className="text-sm text-gray-500">
                      {AUDIT_STATUS_LABELS[a.status]}
                      {a.sent_at ? ` · ${formatDate(a.sent_at)}` : ""}
                    </p>
                  </div>
                  {latestReport?.pdf_url ? (
                    <a
                      href={latestReport.pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-etch-mid"
                    >
                      View PDF
                    </a>
                  ) : (
                    <Link
                      href={`/audits/${a.id}`}
                      className="text-sm font-semibold text-etch-mid"
                    >
                      Open
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
