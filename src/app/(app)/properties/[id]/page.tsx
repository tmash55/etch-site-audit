import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth, formatDate } from "@/lib/dates";
import {
  AUDIT_STATUS_LABELS,
  type Audit,
  type Report,
} from "@/lib/types";
import { startAudit } from "./actions";
import PropertyMeta from "@/components/PropertyMeta";
import VisitTracker from "@/components/VisitTracker";
import Reminders from "@/components/Reminders";
import OwnerNotes from "@/components/OwnerNotes";
import CoverPhotoPicker from "@/components/CoverPhotoPicker";
import ScheduleAudit from "@/components/ScheduleAudit";
import type { PropertyReminder, PropertyVisit } from "@/lib/types";
import { MailIcon, MapPinIcon, PhoneIcon } from "@/components/icons";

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

  const [
    { data: audits },
    { data: propertyTags },
    { data: allTags },
    visitsRes,
    remindersRes,
    { data: candidatePhotos },
  ] = await Promise.all([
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
    supabase
      .from("property_visits")
      .select("*")
      .eq("property_id", id)
      .order("started_at", { ascending: false })
      .limit(10),
    supabase
      .from("property_reminders")
      .select("*")
      .eq("property_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("audit_photos")
      .select("storage_url, audits!inner(property_id)")
      .eq("audits.property_id", id)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  // The visits/reminders tables ship in migration 0006 — until it's applied,
  // these queries error and the CRM sections simply don't render.
  const crmReady = !visitsRes.error && !remindersRes.error;
  const visits = (visitsRes.data ?? []) as PropertyVisit[];
  const reminders = (remindersRes.data ?? []) as PropertyReminder[];
  const activeVisit =
    visits.find((v) => v.ended_at === null && v.user_id === user.id) ?? null;
  const pastVisits = visits.filter((v) => v.ended_at !== null);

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
          <span className="mt-1 flex shrink-0 gap-1.5">
            <Link
              href={`/properties/${property.id}/activity`}
              className="rounded-full border border-etch-soft px-4 py-1.5 text-xs font-bold text-gray-600 transition-transform active:scale-[0.95]"
            >
              Activity
            </Link>
            <Link
              href={`/properties/${property.id}/edit`}
              className="rounded-full border border-etch-soft px-4 py-1.5 text-xs font-bold text-gray-600 transition-transform active:scale-[0.95]"
            >
              Edit
            </Link>
          </span>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          {property.address_line_1}
          {property.address_line_2 ? `, ${property.address_line_2}` : ""},{" "}
          {property.city}, {property.state} {property.postal_code}
        </p>
      </div>

      {/* Primary contact — call, email, or navigate in one tap. */}
      <div className="mt-4 rounded-2xl border border-etch-soft p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Primary Contact
        </p>
        <p className="mt-1 font-bold">{property.owner_contact_name}</p>
        <p className="truncate text-sm text-gray-500">
          {property.owner_contact_email}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {property.owner_contact_phone ? (
            <a
              href={`tel:${property.owner_contact_phone}`}
              className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-3 text-etch-mid transition-transform active:scale-[0.96]"
            >
              <PhoneIcon className="h-5 w-5" />
              <span className="text-[11px] font-bold">Call</span>
            </a>
          ) : (
            <span className="flex flex-col items-center gap-1 rounded-xl bg-etch-soft py-3 text-gray-400">
              <PhoneIcon className="h-5 w-5" />
              <span className="text-[11px] font-bold">No phone</span>
            </span>
          )}
          <a
            href={`mailto:${property.owner_contact_email}`}
            className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-3 text-etch-mid transition-transform active:scale-[0.96]"
          >
            <MailIcon className="h-5 w-5" />
            <span className="text-[11px] font-bold">Email</span>
          </a>
          <a
            href={`https://maps.apple.com/?q=${encodeURIComponent(
              `${property.address_line_1}, ${property.city}, ${property.state} ${property.postal_code}`
            )}`}
            target="_blank"
            rel="noreferrer"
            className="flex flex-col items-center gap-1 rounded-xl bg-etch-bright/10 py-3 text-etch-mid transition-transform active:scale-[0.96]"
          >
            <MapPinIcon className="h-5 w-5" />
            <span className="text-[11px] font-bold">Directions</span>
          </a>
        </div>
      </div>

      <CoverPhotoPicker
        propertyId={property.id}
        initialUrl={property.cover_photo_url ?? null}
        candidates={[
          ...new Set(
            ((candidatePhotos ?? []) as { storage_url: string }[]).map(
              (p) => p.storage_url
            )
          ),
        ]}
      />

      <ScheduleAudit
        propertyId={property.id}
        initialDate={property.next_audit_on ?? null}
        initialNote={property.next_audit_note ?? null}
      />

      {crmReady && (
        <VisitTracker
          propertyId={property.id}
          userId={user.id}
          activeVisit={activeVisit}
          recentVisits={pastVisits}
        />
      )}

      <PropertyMeta
        propertyId={property.id}
        initialTags={tags}
        allTags={allTags ?? []}
        initialNotes={property.notes}
      />

      {crmReady && (
        <>
          <OwnerNotes
            propertyId={property.id}
            initial={{
              owner_interests: property.owner_interests ?? null,
              opportunity_notes: property.opportunity_notes ?? null,
            }}
          />
          <Reminders
            propertyId={property.id}
            userId={user.id}
            initialReminders={reminders}
          />
        </>
      )}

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
            <button
              type="submit"
              className="w-full rounded-full bg-etch-bright py-3 text-base font-semibold text-white transition-transform active:scale-[0.98]"
            >
              Start {formatAuditMonth(month)} Audit
            </button>
            <p className="mt-2 text-center text-xs text-gray-400">
              Photos and notes first — you&apos;ll pick the report template
              before generating.
            </p>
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
