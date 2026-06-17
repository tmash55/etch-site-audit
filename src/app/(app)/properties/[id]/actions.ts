"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth } from "@/lib/dates";

const TEMPLATES = ["standard", "quarterly", "job_packet"];

// Statuses a PM is allowed to wipe and start over from.
const RESETTABLE = ["draft", "generated", "pending_approval", "approved"];

/** Clear an in-progress audit back to an empty draft: removes its photos,
 *  notes, report drafts, and findings so the PM can start the walk over.
 *  Allowed for draft / in-review / approved audits, never for sent ones. */
export async function resetAudit(auditId: string) {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase
    .from("audits")
    .select("id, property_id, status")
    .eq("id", auditId)
    .single();
  if (!audit) throw new Error("Audit not found");
  if (!RESETTABLE.includes(audit.status)) {
    throw new Error("This audit can no longer be reset.");
  }

  // Collect storage objects before deleting their rows.
  const [{ data: photos }, { data: reports }, { data: note }] =
    await Promise.all([
      supabase.from("audit_photos").select("storage_path").eq("audit_id", auditId),
      supabase.from("reports").select("pdf_path").eq("audit_id", auditId),
      supabase.from("audit_notes").select("id").eq("audit_id", auditId).maybeSingle(),
    ]);

  const photoPaths = (photos ?? [])
    .map((p) => p.storage_path)
    .filter(Boolean) as string[];
  const pdfPaths = (reports ?? [])
    .map((r) => r.pdf_path)
    .filter(Boolean) as string[];
  if (photoPaths.length) {
    await supabase.storage.from("audit-photos").remove(photoPaths);
  }
  if (pdfPaths.length) {
    await supabase.storage.from("report-pdfs").remove(pdfPaths);
  }

  // Wipe the audit's child records. findings cascade to finding_photos.
  await Promise.all([
    supabase.from("reports").delete().eq("audit_id", auditId),
    supabase.from("recommendations").delete().eq("audit_id", auditId),
    supabase.from("audit_findings").delete().eq("audit_id", auditId),
    supabase.from("audit_photos").delete().eq("audit_id", auditId),
  ]);

  // Reset notes content (keep the row) and the audit back to a fresh draft.
  if (note) {
    await supabase
      .from("audit_notes")
      .update({
        raw_text: null,
        transcript: null,
        audio_path: null,
        audio_url: null,
        cleaned_summary: null,
        good_observations: null,
        improvement_observations: null,
        upsell_opportunities: null,
      })
      .eq("id", note.id);
  } else {
    await supabase.from("audit_notes").insert({ audit_id: auditId });
  }

  await supabase
    .from("audits")
    .update({
      status: "draft",
      finished_walkthrough_at: null,
      submitted_at: null,
    })
    .eq("id", auditId);

  revalidatePath(`/properties/${audit.property_id}`);
  revalidatePath(`/audits/${auditId}`);
  revalidatePath(`/audits/${auditId}/prepare`);
  revalidatePath(`/audits/${auditId}/review`);
}

export async function startAudit(formData: FormData) {
  const propertyId = String(formData.get("propertyId"));
  const rawTemplate = String(formData.get("template") ?? "standard");
  const template = TEMPLATES.includes(rawTemplate) ? rawTemplate : "standard";
  const auditType = formData.get("auditType") === "custom" ? "custom" : "monthly";
  const title = String(formData.get("title") ?? "").trim() || null;

  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();

  // Monthly audits are one-per-property-per-month: reuse an existing one.
  // Custom audits always create a fresh row.
  if (auditType === "monthly") {
    const { data: existing } = await supabase
      .from("audits")
      .select("id")
      .eq("property_id", propertyId)
      .eq("audit_month", month)
      .eq("audit_type", "monthly")
      .maybeSingle();
    if (existing) redirect(`/audits/${existing.id}`);
  }

  const { data: audit, error } = await supabase
    .from("audits")
    .insert({
      property_id: propertyId,
      pm_user_id: user.id,
      audit_month: month,
      audit_type: auditType,
      title: auditType === "custom" ? title : null,
      template,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !audit) {
    throw new Error(`Could not start audit: ${error?.message}`);
  }

  // One notes row per audit keeps the capture screen simple.
  await supabase.from("audit_notes").insert({ audit_id: audit.id });

  redirect(`/audits/${audit.id}`);
}
