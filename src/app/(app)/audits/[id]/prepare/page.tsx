import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import ReportWorkspace from "@/components/audit/ReportWorkspace";
import type {
  AuditFinding,
  AuditNote,
  AuditPhoto,
  Report,
} from "@/lib/types";

export default async function PreparePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase
    .from("audits")
    .select("*, properties(*)")
    .eq("id", id)
    .single();
  if (!audit) notFound();

  const [
    { data: photos },
    { data: note },
    { data: findingRows },
    { data: report },
    { count: totalProperties },
    { count: sentAudits },
  ] = await Promise.all([
    supabase
      .from("audit_photos")
      .select("*")
      .eq("audit_id", id)
      .order("sort_order")
      .order("created_at"),
    supabase.from("audit_notes").select("*").eq("audit_id", id).maybeSingle(),
    supabase
      .from("audit_findings")
      .select("*, audit_finding_photos(photo_id)")
      .eq("audit_id", id)
      .order("sort_order")
      .order("created_at"),
    supabase
      .from("reports")
      .select("*")
      .eq("audit_id", id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("properties")
      .select("*", { count: "exact", head: true })
      .eq("active", true),
    supabase
      .from("audits")
      .select("*", { count: "exact", head: true })
      .eq("audit_month", audit.audit_month)
      .eq("status", "sent"),
  ]);

  const findings: AuditFinding[] = (findingRows ?? []).map(
    (f: AuditFinding & { audit_finding_photos: { photo_id: string }[] }) => ({
      id: f.id,
      audit_id: f.audit_id,
      kind: f.kind,
      title: f.title,
      detail: f.detail,
      sort_order: f.sort_order,
      created_at: f.created_at,
      photo_ids: (f.audit_finding_photos ?? []).map((x) => x.photo_id),
    })
  );

  // Only treat a report as "generated" once it has copy — matches the old
  // review page's guard so a half-created row doesn't show an empty editor.
  const generatedReport =
    report && (report as Report).generated_copy_json
      ? (report as Report)
      : null;

  return (
    <ReportWorkspace
      audit={audit}
      property={audit.properties}
      photos={(photos ?? []) as AuditPhoto[]}
      note={(note ?? null) as AuditNote | null}
      findings={findings}
      report={generatedReport}
      monthlyProgress={{ sent: sentAudits ?? 0, total: totalProperties ?? 0 }}
    />
  );
}
