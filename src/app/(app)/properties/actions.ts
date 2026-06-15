"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";

export type PropertyFormState = { error?: string };

const REQUIRED = [
  "name",
  "address_line_1",
  "city",
  "state",
  "postal_code",
  "owner_contact_name",
  "owner_contact_email",
] as const;

function readFields(formData: FormData) {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  return {
    name: get("name"),
    address_line_1: get("address_line_1"),
    address_line_2: get("address_line_2") || null,
    city: get("city"),
    state: get("state").toUpperCase(),
    postal_code: get("postal_code"),
    owner_contact_name: get("owner_contact_name"),
    owner_contact_email: get("owner_contact_email").toLowerCase(),
    owner_contact_phone: get("owner_contact_phone") || null,
  };
}

function validate(fields: ReturnType<typeof readFields>): string | null {
  if (REQUIRED.some((k) => !fields[k])) {
    return "Fill in every field except address line 2 and phone.";
  }
  if (!/^\S+@\S+\.\S+$/.test(fields.owner_contact_email)) {
    return "That primary contact email doesn't look right.";
  }
  return null;
}

export async function createProperty(
  _prev: PropertyFormState,
  formData: FormData
): Promise<PropertyFormState> {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const fields = readFields(formData);
  const invalid = validate(fields);
  if (invalid) return { error: invalid };

  const { data, error } = await supabase
    .from("properties")
    .insert({
      ...fields,
      external_source: "manual",
      assigned_pm_user_id: user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "Could not save the property. Try again." };
  }
  redirect(`/properties/${data.id}`);
}

export async function updateProperty(
  _prev: PropertyFormState,
  formData: FormData
): Promise<PropertyFormState> {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const id = String(formData.get("id") ?? "");
  const fields = readFields(formData);
  const invalid = validate(fields);
  if (invalid) return { error: invalid };

  const { error } = await supabase
    .from("properties")
    .update(fields)
    .eq("id", id);

  if (error) {
    return { error: "Could not save the changes. Try again." };
  }
  redirect(`/properties/${id}`);
}
