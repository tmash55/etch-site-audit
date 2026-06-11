import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Email-confirmation links land here with ?code=… — exchange it for a
// session and drop the user on the dashboard.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const origin = request.nextUrl.origin;

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
  }

  // Bad/expired link, or confirmed on a different device (no PKCE verifier
  // cookie here) — the account is still confirmed, so sign-in works.
  return NextResponse.redirect(`${origin}/login?confirmed=1`);
}
