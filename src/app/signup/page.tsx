"use client";

import { useActionState } from "react";
import Image from "next/image";
import Link from "next/link";
import { signUp, type SignUpState } from "./actions";

const inputClass =
  "w-full rounded-[5px] border border-etch-soft bg-surface px-4 py-3.5 text-base outline-none focus:border-etch-bright";

export default function SignUpPage() {
  const [state, formAction, pending] = useActionState<SignUpState, FormData>(
    signUp,
    {}
  );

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

        {state.confirmEmail ? (
          <div className="text-center">
            <h1 className="text-xl font-extrabold tracking-tight">
              Check your email
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-500">
              We sent a confirmation link to{" "}
              <span className="font-semibold text-etch-ink">
                {state.confirmEmail}
              </span>
              . Tap it, then come back here and sign in.
            </p>
            <Link
              href="/login"
              className="mt-8 block w-full rounded-full bg-etch-bright py-3.5 text-base font-semibold text-white transition-transform active:scale-[0.98]"
            >
              Go to Sign In
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mb-4 text-center text-lg font-extrabold tracking-tight">
              Create your account
            </h1>
            <form action={formAction} className="space-y-4">
              <input
                name="name"
                type="text"
                autoComplete="name"
                required
                placeholder="Full name"
                className={inputClass}
              />
              <input
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                placeholder="Email"
                className={inputClass}
              />
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Password (8+ characters)"
                className={inputClass}
              />
              <input
                name="code"
                type="text"
                autoComplete="off"
                required
                placeholder="Team code"
                className={inputClass}
              />
              {state.error && (
                <p className="text-sm text-red-600">{state.error}</p>
              )}
              <button
                type="submit"
                disabled={pending}
                className="w-full rounded-full bg-etch-bright py-3.5 text-base font-semibold text-white disabled:opacity-60"
              >
                {pending ? "Creating account…" : "Create Account"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-gray-500">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-etch-mid">
                Sign in
              </Link>
            </p>
          </>
        )}

        <p className="mt-8 text-center text-xs uppercase tracking-[0.25em] text-gray-400">
          We Grow Together
        </p>
      </div>
    </main>
  );
}
