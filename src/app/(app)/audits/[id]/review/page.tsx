import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import ReviewEditor from "@/components/audit/ReviewEditor";

export default async function ReviewPage({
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

  const [{ data: report }, { data: photos }, { count: totalProperties }, { count: sentAudits }] =
    await Promise.all([
      supabase
        .from("reports")
        .select("*")
        .eq("audit_id", id)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("audit_photos")
        .select("*")
        .eq("audit_id", id)
        .order("sort_order")
        .order("created_at"),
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

  // No generated copy yet — back to the capture screen.
  if (!report?.generated_copy_json) redirect(`/audits/${id}`);

  return (
    <ReviewEditor
      audit={audit}
      property={audit.properties}
      report={report}
      initialPhotos={photos ?? []}
      monthlyProgress={{ sent: sentAudits ?? 0, total: totalProperties ?? 0 }}
    />
  );
}
