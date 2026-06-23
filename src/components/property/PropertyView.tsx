"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatAuditMonth } from "@/lib/dates";
import {
  AUDIT_STATUS_LABELS,
  type Audit,
  type Property,
  type PropertyDocument,
  type PropertyReminder,
  type PropertyVisit,
  type Report,
  type Tag,
} from "@/lib/types";
import type { ActivityEntry } from "@/lib/activity";
import PropertyActionHub from "./PropertyActionHub";
import PropertyTabs, { type PropertyTab } from "./PropertyTabs";
import PropertyReportsPanel from "./PropertyReportsPanel";
import DocumentUploadModal from "./DocumentUploadModal";
import PropertyPhotosPanel, { type PropertyPhoto } from "./PropertyPhotosPanel";
import VisitTracker from "@/components/VisitTracker";
import PropertyMeta from "@/components/PropertyMeta";
import OwnerNotes from "@/components/OwnerNotes";
import Reminders from "@/components/Reminders";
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
  documents: initialDocuments,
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
  documents: PropertyDocument[];
  activity: ActivityEntry[];
  coverCandidates: string[];
  initialTab: PropertyTab;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [tab, setTab] = useState<PropertyTab>(initialTab);
  const [documents, setDocuments] =
    useState<PropertyDocument[]>(initialDocuments);
  const [uploadOpen, setUploadOpen] = useState(false);
  // Visit timer state lives here so the header and the Visits panel stay in
  // sync — start/stop is reachable from either.
  const [visit, setVisit] = useState<PropertyVisit | null>(activeVisit);
  const [endedVisit, setEndedVisit] = useState<PropertyVisit | null>(null);
  const [visitBusy, setVisitBusy] = useState(false);
  const month = formatAuditMonth(
    monthlyAudit?.audit_month ?? new Date().toISOString().slice(0, 7) + "-01"
  );
  const openFollowUps = reminders.filter((r) => !r.done_at).length;

  async function startVisit() {
    if (visit || visitBusy) {
      setTab("overview");
      return;
    }
    setVisitBusy(true);
    try {
      const { data, error } = await supabase
        .from("property_visits")
        .insert({ property_id: property.id, user_id: userId })
        .select("*")
        .single();
      if (error) throw error;
      if (data) setVisit(data as PropertyVisit);
      setTab("overview");
    } catch (e) {
      console.error("Failed to start visit", e);
      alert("Couldn't start the visit timer. Please try again.");
    } finally {
      setVisitBusy(false);
    }
  }

  async function endVisit() {
    if (!visit || visitBusy) return;
    setVisitBusy(true);
    const ended_at = new Date().toISOString();
    try {
      // Only flip the UI to "ended" once the end has actually persisted —
      // otherwise an aborted request (e.g. navigating away on mobile) would
      // leave ended_at null in the DB and the timer would resume on return.
      const { error } = await supabase
        .from("property_visits")
        .update({ ended_at })
        .eq("id", visit.id);
      if (error) throw error;
      setEndedVisit({ ...visit, ended_at });
      setVisit(null);
      setTab("overview");
    } catch (e) {
      console.error("Failed to end visit", e);
      alert("Couldn't stop the visit timer. Please try again.");
    } finally {
      setVisitBusy(false);
    }
  }

  async function saveVisit(notes: string, talked: boolean, cancelled: boolean) {
    if (!endedVisit) return;
    setVisitBusy(true);
    try {
      const { error } = await supabase
        .from("property_visits")
        .update({
          notes: notes.trim() || null,
          talked_to_owner: cancelled ? false : talked,
          cancelled,
        })
        .eq("id", endedVisit.id);
      if (error) throw error;
      setEndedVisit(null);
      router.refresh();
    } catch (e) {
      console.error("Failed to save visit", e);
      alert("Couldn't save the visit notes. Please try again.");
    } finally {
      setVisitBusy(false);
    }
  }

  async function deleteDocument(id: string) {
    const doc = documents.find((d) => d.id === id);
    if (!doc) return;
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    try {
      await supabase.from("property_documents").delete().eq("id", id);
      await supabase.storage
        .from("property-documents")
        .remove([doc.storage_path]);
    } catch (e) {
      console.error("Failed to delete document", e);
      // Restore the row so the UI reflects reality if the delete failed.
      setDocuments((prev) => [doc, ...prev]);
      alert("Couldn't delete the document. Please try again.");
    }
  }

  return (
    <div>
      <PropertyActionHub
        property={property}
        monthlyAudit={monthlyAudit}
        latestReportUrl={latestReportUrl}
        monthLabel={month}
        coverCandidates={coverCandidates}
        tags={tags.map((t) => t.name)}
        openFollowUps={openFollowUps}
        activeVisit={visit}
        onTab={setTab}
        onStartVisit={startVisit}
        onEndVisit={endVisit}
        onUploadDocument={() => setUploadOpen(true)}
      />

      <PropertyTabs tab={tab} onTab={setTab} />

      <div className="mt-5">
        {tab === "overview" && (
          <div className="space-y-6">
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

            {/* Primary contact detail (name/badge live in the header) */}
            <div className="rounded-2xl border border-etch-soft p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
                Primary Contact
              </p>
              <p className="mt-1 font-bold">{property.owner_contact_name}</p>
              <a
                href={`mailto:${property.owner_contact_email}`}
                className="block truncate text-sm text-etch-mid"
              >
                {property.owner_contact_email}
              </a>
              {property.owner_contact_phone && (
                <a
                  href={`tel:${property.owner_contact_phone}`}
                  className="text-sm text-etch-mid"
                >
                  {property.owner_contact_phone}
                </a>
              )}
            </div>

            {crmReady && (
              <VisitTracker
                activeVisit={visit}
                endedVisit={endedVisit}
                recentVisits={pastVisits}
                busy={visitBusy}
                onStart={startVisit}
                onEnd={endVisit}
                onSave={saveVisit}
              />
            )}
          </div>
        )}

        {tab === "schedule" && (
          <ScheduleAudit
            propertyId={property.id}
            initialDate={property.next_audit_on ?? null}
            initialNote={property.next_audit_note ?? null}
            initialRecurring={property.audit_recurring ?? false}
          />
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

        {tab === "reports" && (
          <PropertyReportsPanel
            audits={auditsWithReports}
            documents={documents}
            onUpload={() => setUploadOpen(true)}
            onDeleteDocument={deleteDocument}
          />
        )}

        {tab === "activity" &&
          (activity.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-400">
              No activity logged yet.
            </p>
          ) : (
            <ActivityFeed entries={activity} />
          ))}
      </div>

      {uploadOpen && (
        <DocumentUploadModal
          propertyId={property.id}
          userId={userId}
          onClose={() => setUploadOpen(false)}
          onUploaded={(doc) => setDocuments((prev) => [doc, ...prev])}
        />
      )}
    </div>
  );
}
