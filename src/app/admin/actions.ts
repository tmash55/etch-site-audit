"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/supabase/server";

async function assertAdmin() {
  const { supabase, user } = await requireUser();
  if (!user) throw new Error("Unauthorized");
  const { data } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();
  if (!data || !["admin", "manager"].includes(data.role)) {
    throw new Error("Forbidden");
  }
  return supabase;
}

export type AdminActionState = { error?: string; ok?: boolean };

/** Create a new PM account via the Auth admin API (service key, server-only). */
export async function createPm(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await assertAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
    return { error: "Name, a valid email, and an 8+ char password are required." };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return { error: "Server is missing SUPABASE_SECRET_KEY." };

  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id) {
    return {
      error:
        body?.msg === "email_exists" || body?.code === "email_exists"
          ? "An account with that email already exists."
          : "Could not create the account.",
    };
  }
  // The signup trigger creates public.users; ensure name + PM role.
  await fetch(`${url}/rest/v1/users?id=eq.${body.id}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, role: "project_manager", active: true }),
  });

  revalidatePath("/admin");
  return { ok: true };
}

/** Deactivate / reactivate a PM (hides from team views, keeps history). */
export async function setPmActive(formData: FormData): Promise<void> {
  const supabase = await assertAdmin();
  const id = String(formData.get("id"));
  const active = String(formData.get("active")) === "true";
  await supabase.from("users").update({ active }).eq("id", id);
  revalidatePath("/admin");
  revalidatePath(`/admin/pm/${id}`);
}
