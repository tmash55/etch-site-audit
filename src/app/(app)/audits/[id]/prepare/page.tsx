import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import PrepareReport from "@/components/audit/PrepareReport";
import type { AuditNote, AuditPhoto } from "@/lib/types";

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

  const [{ data: photos }, { data: note }] = await Promise.all([
    supabase
      .from("audit_photos")
      .select("*")
      .eq("audit_id", id)
      .order("sort_order")
      .order("created_at"),
    supabase.from("audit_notes").select("*").eq("audit_id", id).maybeSingle(),
  ]);

  return (
    <PrepareReport
      audit={audit}
      property={audit.properties}
      photos={(photos ?? []) as AuditPhoto[]}
      note={(note ?? null) as AuditNote | null}
    />
  );
}
