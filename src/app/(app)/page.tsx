import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth } from "@/lib/dates";
import PropertyList from "@/components/PropertyList";
import { ArrowRightIcon } from "@/components/icons";
import type { Audit, Property } from "@/lib/types";

const IN_PROGRESS_STATUSES = new Set(["draft", "generated", "pending_approval"]);

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();

  const [{ data: profile }, { data: properties }, { data: audits }] =
    await Promise.all([
      supabase.from("users").select("name").eq("id", user.id).single(),
      supabase
        .from("properties")
        .select("*, property_tags(tags(id, name))")
        .eq("active", true)
        .order("name"),
      supabase.from("audits").select("*").eq("audit_month", month),
    ]);

  const tagsByProperty: Record<string, string[]> = Object.fromEntries(
    (properties ?? []).map((p) => [
      p.id,
      (p.property_tags ?? [])
        .map((pt: { tags: { name: string } | null }) => pt.tags?.name)
        .filter(Boolean)
        .sort(),
    ])
  );

  const auditByProperty = new Map<string, Audit>(
    (audits ?? []).map((a: Audit) => [a.property_id, a])
  );
  const total = properties?.length ?? 0;
  const sent = (audits ?? []).filter((a: Audit) => a.status === "sent").length;
  const remaining = total - sent;
  const pct = total ? sent / total : 0;

  // The property a PM should hit next: anything untouched this month,
  // otherwise the first audit still sitting in progress.
  const nextProperty =
    (properties ?? []).find((p) => !auditByProperty.has(p.id)) ??
    (properties ?? []).find((p) =>
      IN_PROGRESS_STATUSES.has(auditByProperty.get(p.id)?.status ?? "")
    );

  const firstName = profile?.name?.split(" ")[0] ?? "there";

  // Progress ring geometry (r=30 → circumference ≈ 188.5)
  const RING_C = 2 * Math.PI * 30;

  return (
    <div>
      <div className="mb-5 mt-2">
        <h1 className="text-2xl font-extrabold tracking-tight">
          Hi {firstName}
        </h1>

        <div className="mt-4 flex items-center gap-4">
          <svg
            viewBox="0 0 72 72"
            className="h-[72px] w-[72px] shrink-0 -rotate-90"
            role="img"
            aria-label={`${sent} of ${total} reports sent`}
          >
            <circle
              cx="36"
              cy="36"
              r="30"
              fill="none"
              strokeWidth="9"
              className="stroke-etch-soft"
            />
            <circle
              cx="36"
              cy="36"
              r="30"
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C * (1 - pct)}
              className="stroke-etch-bright transition-all duration-700"
            />
          </svg>
          <div className="min-w-0">
            <p className="text-3xl font-extrabold tracking-tight">
              {sent}
              <span className="text-gray-300"> / </span>
              {total}
              <span className="ml-2 text-sm font-semibold text-gray-400">
                sent
              </span>
            </p>
            <p className="mt-0.5 text-sm text-gray-500">
              {total === 0
                ? `${formatAuditMonth(month)} — no properties yet`
                : remaining === 0
                  ? `${formatAuditMonth(month)} complete. Every report is out.`
                  : `${remaining} to go · ${formatAuditMonth(month)}`}
            </p>
          </div>
        </div>
      </div>

      <PropertyList
        properties={(properties ?? []) as Property[]}
        auditsByProperty={Object.fromEntries(auditByProperty)}
        tagsByProperty={tagsByProperty}
      />

      <div className="mt-8 space-y-4 pb-24 text-center">
        <Link
          href="/properties/new"
          className="inline-block rounded-full border-2 border-etch-bright px-6 py-2.5 text-sm font-bold text-etch-mid transition-transform active:scale-[0.97]"
        >
          + Add Property
        </Link>
        <div>
          <a
            href="/import"
            className="text-xs font-semibold uppercase tracking-wider text-gray-400"
          >
            Import properties from CSV
          </a>
        </div>
      </div>

      {nextProperty && remaining > 0 && (
        <Link
          href={`/properties/${nextProperty.id}`}
          className="fixed right-4 z-30 flex items-center gap-2 rounded-full bg-etch-deep py-3.5 pl-5 pr-4 text-sm font-bold text-white shadow-lg shadow-etch-deep/30 transition-transform active:scale-[0.96]"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 1.25rem)" }}
        >
          Next audit <ArrowRightIcon />
        </Link>
      )}
    </div>
  );
}
