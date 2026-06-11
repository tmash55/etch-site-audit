"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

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
