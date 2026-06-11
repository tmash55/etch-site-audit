"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth } from "@/lib/dates";

const TEMPLATES = ["standard", "quarterly", "minimal"];

export async function startAudit(formData: FormData) {
  const propertyId = String(formData.get("propertyId"));
  const rawTemplate = String(formData.get("template") ?? "standard");
  const template = TEMPLATES.includes(rawTemplate) ? rawTemplate : "standard";
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();

  // Reuse an existing audit for this month if one was already started.
  const { data: existing } = await supabase
    .from("audits")
    .select("id")
    .eq("property_id", propertyId)
    .eq("audit_month", month)
    .maybeSingle();

  if (existing) redirect(`/audits/${existing.id}`);

  const { data: audit, error } = await supabase
    .from("audits")
    .insert({
      property_id: propertyId,
      pm_user_id: user.id,
      audit_month: month,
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
