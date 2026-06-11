"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type SignUpState = {
  error?: string;
  confirmEmail?: string;
};

export async function signUp(
  _prev: SignUpState,
  formData: FormData
): Promise<SignUpState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("code") ?? "").trim();

  if (!name || !email || password.length < 8) {
    return { error: "Fill in every field — password needs 8+ characters." };
  }

  // Keeps signup limited to the Etch team without an invite system.
  const teamCode = process.env.ETCH_SIGNUP_CODE;
  if (teamCode && code.toLowerCase() !== teamCode.toLowerCase()) {
    return { error: "That team code isn't right. Ask your Etch admin for it." };
  }

  const origin =
    (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_APP_URL ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // The DB trigger copies `name` into public.users on signup.
      data: { name },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });

  if (error) {
    return {
      error:
        error.code === "user_already_exists"
          ? "An account with that email already exists — try signing in."
          : "Could not create the account. Check the details and try again.",
    };
  }

  // Email confirmation off (or already confirmed) → straight in.
  if (data.session) redirect("/");

  return { confirmEmail: email };
}
