import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { requireUser } from "@/lib/supabase/server";
import SignOutButton from "@/components/SignOutButton";
import TabBar from "@/components/TabBar";
import { ThemeToggleButton } from "@/components/ThemeToggle";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();
  const isAdmin = !!profile && ["admin", "manager"].includes(profile.role);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-etch-soft bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2.5">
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
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.3em] text-etch-ink sm:inline">
              Site Audit
            </span>
          </Link>
          <nav className="hidden items-center gap-5 sm:flex">
            {isAdmin && (
              <Link
                href="/admin"
                className="text-[11px] font-bold uppercase tracking-wider text-etch-mid transition-colors hover:text-etch-bright"
              >
                Team
              </Link>
            )}
            <Link
              href="/reports"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500 transition-colors hover:text-etch-mid"
            >
              Reports
            </Link>
            <Link
              href="/activity"
              className="text-[11px] font-bold uppercase tracking-wider text-gray-500 transition-colors hover:text-etch-mid"
            >
              Activity
            </Link>
            <ThemeToggleButton />
            <SignOutButton />
          </nav>
          <span className="sm:hidden">
            <ThemeToggleButton />
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10 pt-4 safe-bottom">
        {children}
      </main>
      <TabBar isAdmin={isAdmin} />
    </div>
  );
}
