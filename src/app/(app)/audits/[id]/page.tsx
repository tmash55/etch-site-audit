import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import AuditCapture from "@/components/audit/AuditCapture";

export default async function AuditPage({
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

  // Older audits may predate the auto-created notes row.
  let noteRow = note;
  if (!noteRow) {
    const { data: created } = await supabase
      .from("audit_notes")
      .insert({ audit_id: id })
      .select("*")
      .single();
    noteRow = created;
  }

  return (
    <AuditCapture
      audit={audit}
      property={audit.properties}
      initialPhotos={photos ?? []}
      initialNote={noteRow!}
    />
  );
}
