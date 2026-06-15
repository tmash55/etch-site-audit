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
  city: string;
  pmId: string | null;
  bucket: "todo" | "open" | "sent";
  coverUrl: string | null;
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
    { data: monthAuditTiming },
    { data: monthVisits },
    activity,
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, name, email, role, active")
      .order("name"),
    supabase
      .from("properties")
      .select("id, name, address_line_1, city, assigned_pm_user_id, cover_photo_url")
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
    supabase
      .from("audits")
      .select("submitted_at, sent_at")
      .eq("audit_month", month)
      .not("sent_at", "is", null)
      .not("submitted_at", "is", null),
    supabase
      .from("property_visits")
      .select("user_id, started_at, ended_at")
      .gte("started_at", month)
      .not("ended_at", "is", null),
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
    city: p.city,
    pmId: p.assigned_pm_user_id,
    bucket: bucketOf(p.id),
    coverUrl: p.cover_photo_url ?? null,
  }));

  // Active PMs (and managers) who can hold property assignments.
  const pms: AdminPm[] = (users ?? [])
    .filter(
      (u) =>
        u.active !== false &&
        ["project_manager", "manager", "admin"].includes(u.role)
    )
    .map((u) => ({ id: u.id, name: u.name || u.email }));

  // Org metrics: avg turnaround (submit → send) and hours on site this month.
  const turnarounds = (monthAuditTiming ?? [])
    .map(
      (a: { submitted_at: string; sent_at: string }) =>
        (new Date(a.sent_at).getTime() - new Date(a.submitted_at).getTime()) /
        86400000
    )
    .filter((d) => d >= 0);
  const avgTurnaroundDays = turnarounds.length
    ? turnarounds.reduce((s, d) => s + d, 0) / turnarounds.length
    : null;

  const minutesByPm: Record<string, number> = {};
  let totalMinutes = 0;
  for (const v of (monthVisits ?? []) as {
    user_id: string;
    started_at: string;
    ended_at: string;
  }[]) {
    const mins = Math.max(
      0,
      Math.round(
        (new Date(v.ended_at).getTime() - new Date(v.started_at).getTime()) /
          60000
      )
    );
    minutesByPm[v.user_id] = (minutesByPm[v.user_id] ?? 0) + mins;
    totalMinutes += mins;
  }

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
      metrics={{
        avgTurnaroundDays,
        hoursOnSite: Math.round(totalMinutes / 6) / 10,
      }}
      minutesByPm={minutesByPm}
    />
  );
}
