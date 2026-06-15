import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import {
  currentAuditMonth,
  formatAuditMonth,
  lastAuditMonths,
  shortMonth,
} from "@/lib/dates";
import { fetchActivity } from "@/lib/activity";
import AdminDashboard from "@/components/admin/AdminDashboard";
import type { Audit } from "@/lib/types";

export type AdminProperty = {
  id: string;
  name: string;
  address: string;
  pmId: string | null;
  bucket: "todo" | "open" | "sent";
};
export type AdminPm = { id: string; name: string };

export default async function AdminPage() {
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();
  const trendMonths = lastAuditMonths(6);

  const [
    { data: users },
    { data: properties },
    { data: audits },
    { data: trendAudits },
    activity,
  ] = await Promise.all([
    supabase.from("users").select("id, name, email, role").order("name"),
    supabase
      .from("properties")
      .select("id, name, address_line_1, city, assigned_pm_user_id")
      .eq("active", true)
      .order("name"),
    supabase
      .from("audits")
      .select("property_id, status")
      .eq("audit_month", month),
    supabase
      .from("audits")
      .select("audit_month, status")
      .in("audit_month", trendMonths),
    fetchActivity(supabase),
  ]);

  const auditByProperty = new Map<string, string>(
    (audits ?? []).map((a: Pick<Audit, "property_id" | "status">) => [
      a.property_id,
      a.status,
    ])
  );

  const bucketOf = (propertyId: string): AdminProperty["bucket"] => {
    const status = auditByProperty.get(propertyId);
    if (!status) return "todo";
    if (status === "sent" || status === "archived") return "sent";
    return "open";
  };

  const adminProperties: AdminProperty[] = (properties ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    address: `${p.address_line_1}, ${p.city}`,
    pmId: p.assigned_pm_user_id,
    bucket: bucketOf(p.id),
  }));

  // PMs (and managers) who can hold property assignments.
  const pms: AdminPm[] = (users ?? [])
    .filter((u) => ["project_manager", "manager", "admin"].includes(u.role))
    .map((u) => ({ id: u.id, name: u.name || u.email }));

  const trend = trendMonths.map((m) => ({
    label: shortMonth(m),
    month: m,
    count: (trendAudits ?? []).filter(
      (a: { audit_month: string; status: string }) =>
        a.audit_month === m && a.status === "sent"
    ).length,
  }));

  return (
    <AdminDashboard
      monthLabel={formatAuditMonth(month)}
      properties={adminProperties}
      pms={pms}
      trend={trend}
      currentMonth={month}
      activity={activity.slice(0, 12)}
    />
  );
}
