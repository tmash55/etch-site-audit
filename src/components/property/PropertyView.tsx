"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatAuditMonth, formatDate } from "@/lib/dates";
import {
  AUDIT_STATUS_LABELS,
  type Audit,
  type Property,
  type PropertyReminder,
  type PropertyVisit,
  type Report,
  type Tag,
} from "@/lib/types";
import type { ActivityEntry } from "@/lib/activity";
import PropertyActionHub from "./PropertyActionHub";
import PropertyTabs, { type PropertyTab } from "./PropertyTabs";
import PropertyReportsPanel from "./PropertyReportsPanel";
import PropertyPhotosPanel, { type PropertyPhoto } from "./PropertyPhotosPanel";
import VisitTracker from "@/components/VisitTracker";
import PropertyMeta from "@/components/PropertyMeta";
import OwnerNotes from "@/components/OwnerNotes";
import Reminders from "@/components/Reminders";
import CoverPhotoPicker from "@/components/CoverPhotoPicker";
import ScheduleAudit from "@/components/ScheduleAudit";
import ActivityFeed from "@/components/ActivityFeed";

type AuditWithReports = Audit & { reports: Report[] };

export default function PropertyView({
  property,
  userId,
  crmReady,
  monthlyAudit,
  latestReportUrl,
  auditsWithReports,
  tags,
  allTags,
  activeVisit,
  pastVisits,
  reminders,
  photos,
  activity,
  coverCandidates,
  initialTab,
}: {
  property: Property;
  userId: string;
  crmReady: boolean;
  monthlyAudit: Audit | null;
  latestReportUrl: string | null;
  auditsWithReports: AuditWithReports[];
  tags: Tag[];
  allTags: Tag[];
  activeVisit: PropertyVisit | null;
  pastVisits: PropertyVisit[];
  reminders: PropertyReminder[];
  photos: PropertyPhoto[];
  activity: ActivityEntry[];
  coverCandidates: string[];
  initialTab: PropertyTab;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<PropertyTab>(initialTab);
  const month = formatAuditMonth(
    monthlyAudit?.audit_month ?? new Date().toISOString().slice(0, 7) + "-01"
  );
  const openFollowUps = reminders.filter((r) => !r.done_at).length;

  async function startVisit() {
    if (activeVisit) {
      setTab("overview");
      return;
    }
    await createClient()
      .from("property_visits")
      .insert({ property_id: property.id, user_id: userId });
    setTab("overview");
    router.refresh();
  }

  return (
    <div>
      <PropertyActionHub
        property={property}
        monthlyAudit={monthlyAudit}
        latestReportUrl={latestReportUrl}
        monthLabel={month}
        tags={tags.map((t) => t.name)}
        nextAuditOn={property.next_audit_on ? formatDate(property.next_audit_on) : null}
        openFollowUps={openFollowUps}
        activeVisit={!!activeVisit}
        onTab={setTab}
        onStartVisit={startVisit}
      />

      <PropertyTabs tab={tab} onTab={setTab} />

      <div className="mt-5">
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-etch-soft p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
                Primary Contact
              </p>
              <p className="mt-1 font-bold">{property.owner_contact_name}</p>
              <p className="truncate text-sm text-gray-500">{property.owner_contact_email}</p>
              {property.owner_contact_phone && (
                <p className="text-sm text-gray-500">{property.owner_contact_phone}</p>
              )}
            </div>

            <div className="rounded-2xl border border-etch-soft p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
                {month} Audit
              </p>
              <p className="mt-1 font-semibold">
                {monthlyAudit
                  ? AUDIT_STATUS_LABELS[monthlyAudit.status]
                  : "Not started yet"}
              </p>
              {latestReportUrl && (
                <a
                  href={latestReportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-sm font-semibold text-etch-mid"
                >
                  View latest report PDF →
                </a>
              )}
            </div>

            {crmReady && (
              <VisitTracker
                propertyId={property.id}
                userId={userId}
                activeVisit={activeVisit}
                recentVisits={pastVisits}
              />
            )}

            <ScheduleAudit
              propertyId={property.id}
              initialDate={property.next_audit_on ?? null}
              initialNote={property.next_audit_note ?? null}
            />

            <CoverPhotoPicker
              propertyId={property.id}
              initialUrl={property.cover_photo_url ?? null}
              candidates={coverCandidates}
            />
          </div>
        )}

        {tab === "notes" && (
          <div className="space-y-2">
            <PropertyMeta
              propertyId={property.id}
              initialTags={tags}
              allTags={allTags}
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
                  userId={userId}
                  initialReminders={reminders}
                />
              </>
            )}
          </div>
        )}

        {tab === "photos" && <PropertyPhotosPanel photos={photos} />}

        {tab === "reports" && <PropertyReportsPanel audits={auditsWithReports} />}

        {tab === "activity" &&
          (activity.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-400">
              No activity logged yet.
            </p>
          ) : (
            <ActivityFeed entries={activity} />
          ))}
      </div>

      <div className="mt-10 text-center">
        <a
          href={`/properties/${property.id}/edit`}
          className="text-xs font-semibold uppercase tracking-wider text-gray-400"
        >
          Edit property details
        </a>
      </div>
    </div>
  );
}
