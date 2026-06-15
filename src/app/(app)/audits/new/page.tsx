import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth } from "@/lib/dates";
import NewAuditPicker from "@/components/NewAuditPicker";
import type { Audit, Property } from "@/lib/types";

export default async function NewAuditPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();
  const [{ data: properties }, { data: audits }] = await Promise.all([
    supabase
      .from("properties")
      .select("*")
      .eq("active", true)
      .order("name"),
    supabase
      .from("audits")
      .select("*")
      .eq("audit_month", month)
      .eq("audit_type", "monthly"),
  ]);

  const auditByProperty: Record<string, Audit> = Object.fromEntries(
    (audits ?? []).map((a: Audit) => [a.property_id, a])
  );

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-etch-mid">
        ← Dashboard
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">New Audit</h1>
      <p className="mt-1 text-sm text-gray-500">
        Pick the property you&apos;re walking — {formatAuditMonth(month)}.
      </p>

      <NewAuditPicker
        properties={(properties ?? []) as Property[]}
        auditsByProperty={auditByProperty}
      />
    </div>
  );
}
