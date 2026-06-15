import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { requireUser } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import { ThemeToggleButton } from "@/components/ThemeToggle";

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();
  // Owner/manager only — PMs get bounced back to their own dashboard.
  if (!profile || !["admin", "manager"].includes(profile.role)) redirect("/");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-etch-soft bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Image
              src="/brand/etch-logo-ui-light.png"
              alt="Etch"
              width={51}
              height={30}
              priority
              className="dark:hidden"
            />
            <Image
              src="/brand/etch-logo-ui-dark.png"
              alt="Etch"
              width={51}
              height={30}
              priority
              className="hidden dark:block"
            />
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-etch-ink">
              Team Dashboard
            </span>
          </div>
          <nav className="flex items-center gap-5">
            <Link
              href="/admin"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500 transition-colors hover:text-etch-mid"
            >
              Overview
            </Link>
            <Link
              href="/admin/pipeline"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500 transition-colors hover:text-etch-mid"
            >
              Pipeline
            </Link>
            <Link
              href="/"
              className="hidden text-[11px] font-bold uppercase tracking-wider text-gray-500 transition-colors hover:text-etch-mid sm:inline"
            >
              My Audits
            </Link>
            <ThemeToggleButton />
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-16 pt-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
