"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

// Flip NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED=true once the Google Cloud OAuth client
// + Supabase Google provider are configured, to reveal Sign in with Google.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const confirmed = useSearchParams().get("confirmed") === "1";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setError("Invalid email or password.");
      setLoading(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function signInWithGoogle() {
    setError(null);
    const supabase = createClient();
    // Request Gmail draft access + offline so we get a refresh token; restrict
    // the picker to the Etch Workspace.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        scopes: "https://www.googleapis.com/auth/gmail.compose",
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
          hd: "etchoutdoor.com",
        },
      },
    });
    if (error) setError("Could not start Google sign-in. Please try again.");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 safe-bottom">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex flex-col items-center">
          <Image
            src="/brand/etch-logo-ui-light.png"
            alt="Etch Outdoor Living"
            width={136}
            height={80}
            priority
            className="dark:hidden"
          />
          <Image
            src="/brand/etch-logo-ui-dark.png"
            alt="Etch Outdoor Living"
            width={136}
            height={80}
            priority
            className="hidden dark:block"
          />
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.35em] text-etch-ink">
            Site Audit
          </p>
        </div>

        {confirmed && (
          <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-800">
            Email confirmed — sign in below.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-[5px] border border-etch-soft bg-surface px-4 py-3.5 text-base outline-none focus:border-etch-bright"
          />
          <input
            type="password"
            autoComplete="current-password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-[5px] border border-etch-soft bg-surface px-4 py-3.5 text-base outline-none focus:border-etch-bright"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-etch-bright py-3.5 text-base font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>

        {GOOGLE_ENABLED && (
          <>
            <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-400">
              <span className="h-px flex-1 bg-etch-soft" />
              or
              <span className="h-px flex-1 bg-etch-soft" />
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="flex w-full items-center justify-center gap-2.5 rounded-full border border-etch-soft bg-surface py-3.5 text-base font-semibold transition-transform active:scale-[0.98]"
            >
              <GoogleGlyph />
              Sign in with Google
            </button>
          </>
        )}

        <p className="mt-6 text-center text-sm text-gray-500">
          New to the team?{" "}
          <Link href="/signup" className="font-semibold text-etch-mid">
            Create an account
          </Link>
        </p>

        <p className="mt-8 text-center text-xs uppercase tracking-[0.25em] text-gray-400">
          We Grow Together
        </p>
      </div>
    </main>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.46 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}
