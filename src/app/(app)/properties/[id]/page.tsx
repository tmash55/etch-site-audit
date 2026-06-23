import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth } from "@/lib/dates";
import { fetchActivity } from "@/lib/activity";
import type {
  Audit,
  PropertyDocument,
  PropertyReminder,
  PropertyVisit,
  Report,
  Tag,
} from "@/lib/types";
import PropertyView from "@/components/property/PropertyView";
import type { PropertyTab } from "@/components/property/PropertyTabs";
import type { PropertyPhoto } from "@/components/property/PropertyPhotosPanel";

const VALID_TABS = [
  "overview",
  "notes",
  "schedule",
  "photos",
  "reports",
  "activity",
];

export default async function PropertyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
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
    { data: photoRows },
    documentsRes,
    activity,
  ] = await Promise.all([
    supabase
      .from("audits")
      .select("*, reports(*)")
      .eq("property_id", id)
      .order("audit_month", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("property_tags").select("tags(id, name)").eq("property_id", id),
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
      .select("id, storage_url, category, caption, created_at, audits!inner(property_id)")
      .eq("audits.property_id", id)
      .order("created_at", { ascending: false })
      .limit(120),
    supabase
      .from("property_documents")
      .select("*")
      .eq("property_id", id)
      .order("created_at", { ascending: false }),
    fetchActivity(supabase, id),
  ]);

  // Documents are a newer feature; if the table/migration isn't present yet,
  // degrade gracefully rather than failing the whole property page.
  const documents = (documentsRes.error ? [] : documentsRes.data ?? []) as PropertyDocument[];

  const crmReady = !visitsRes.error && !remindersRes.error;
  const visits = (visitsRes.data ?? []) as PropertyVisit[];
  const reminders = (remindersRes.data ?? []) as PropertyReminder[];
  const activeVisit =
    visits.find((v) => v.ended_at === null && v.user_id === user.id) ?? null;
  const pastVisits = visits.filter((v) => v.ended_at !== null);

  const tags = (propertyTags ?? [])
    .map((pt) => pt.tags as unknown as Tag)
    .filter(Boolean);

  const auditsWithReports = (audits ?? []) as (Audit & { reports: Report[] })[];
  const month = currentAuditMonth();
  const monthlyAudit =
    auditsWithReports.find(
      (a) => a.audit_month === month && a.audit_type === "monthly"
    ) ?? null;
  const latestReportUrl = monthlyAudit
    ? [...(monthlyAudit.reports ?? [])].sort((x, y) => y.version - x.version)[0]
        ?.pdf_url ?? null
    : null;

  const photos: PropertyPhoto[] = (photoRows ?? []).map((p) => ({
    id: p.id,
    storage_url: p.storage_url,
    category: p.category,
    caption: p.caption,
    created_at: p.created_at,
  }));
  const coverCandidates = [...new Set(photos.map((p) => p.storage_url))].slice(0, 12);

  const initialTab: PropertyTab = VALID_TABS.includes(tab ?? "")
    ? (tab as PropertyTab)
    : "overview";

  return (
    <PropertyView
      property={property}
      userId={user.id}
      crmReady={crmReady}
      monthlyAudit={monthlyAudit}
      latestReportUrl={latestReportUrl}
      auditsWithReports={auditsWithReports}
      tags={tags}
      allTags={allTags ?? []}
      activeVisit={activeVisit}
      pastVisits={pastVisits}
      reminders={reminders}
      photos={photos}
      documents={documents}
      activity={activity}
      coverCandidates={coverCandidates}
      initialTab={initialTab}
    />
  );
}
