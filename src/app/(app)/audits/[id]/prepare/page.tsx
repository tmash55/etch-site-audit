import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import PrepareReport from "@/components/audit/PrepareReport";
import type { AuditFinding, AuditNote, AuditPhoto } from "@/lib/types";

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

  const [{ data: photos }, { data: note }, { data: findingRows }] =
    await Promise.all([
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

  return (
    <PrepareReport
      audit={audit}
      property={audit.properties}
      photos={(photos ?? []) as AuditPhoto[]}
      note={(note ?? null) as AuditNote | null}
      findings={findings}
    />
  );
}
