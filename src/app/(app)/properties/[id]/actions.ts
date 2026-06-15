"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth } from "@/lib/dates";

const TEMPLATES = ["standard", "quarterly", "minimal"];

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
