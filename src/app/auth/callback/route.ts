import { NextResponse, type NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.compose";

// Landing point for both email-confirmation links and the Sign in with Google
// flow. For Google we also capture the one-time provider_refresh_token (only
// returned with access_type=offline + prompt=consent) and stash it so we can
// create Gmail drafts on the PM's behalf later.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const origin = request.nextUrl.origin;

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await captureGoogleRefreshToken(data);
      return NextResponse.redirect(`${origin}/`);
    }
  }

  // Bad/expired link, or confirmed on a different device (no PKCE verifier
  // cookie here) — the account is still confirmed, so sign-in works.
  return NextResponse.redirect(`${origin}/login?confirmed=1`);
}

type ExchangeData = Awaited<
  ReturnType<
    Awaited<ReturnType<typeof createClient>>["auth"]["exchangeCodeForSession"]
  >
>["data"];

async function captureGoogleRefreshToken(data: ExchangeData) {
  const session = data.session;
  const user = data.user ?? session?.user;
  const refreshToken = session?.provider_refresh_token;
  const email = user?.email ?? "";

  // Only persist for Google sign-ins that returned a refresh token and belong
  // to the Etch Workspace.
  if (!refreshToken || !user || !email.endsWith("@etchoutdoor.com")) return;

  try {
    const admin = createServiceClient();
    await admin.from("google_accounts").upsert(
      {
        user_id: user.id,
        google_email: email,
        refresh_token: refreshToken,
        scope: GMAIL_SCOPE,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    await admin.from("users").update({ gmail_connected: true }).eq("id", user.id);
  } catch (e) {
    // Don't block sign-in on a token-store hiccup; the PM can reconnect.
    console.error("Failed to store Google refresh token", e);
  }
}
