import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { currentAuditMonth, formatAuditMonth } from "@/lib/dates";
import { setPmActive } from "../../actions";
import type { Audit } from "@/lib/types";

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function PmDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  if (!user) redirect("/login");

  const month = currentAuditMonth();
  const [{ data: pm }, { data: properties }, { data: audits }, { data: visits }, { data: recs }] =
    await Promise.all([
      supabase.from("users").select("id, name, email, active").eq("id", id).single(),
      supabase
        .from("properties")
        .select("id, name, address_line_1, city")
        .eq("assigned_pm_user_id", id)
        .eq("active", true)
        .order("name"),
      supabase.from("audits").select("property_id, status").eq("audit_month", month).eq("pm_user_id", id),
      supabase
        .from("property_visits")
        .select("started_at, ended_at")
        .eq("user_id", id)
        .gte("started_at", month)
        .not("ended_at", "is", null),
      supabase
        .from("recommendations")
        .select("estimated_value, status, properties!inner(assigned_pm_user_id)")
        .eq("properties.assigned_pm_user_id", id),
    ]);

  if (!pm) notFound();

  const statusByProp = new Map<string, string>(
    (audits ?? []).map((a: Pick<Audit, "property_id" | "status">) => [a.property_id, a.status])
  );
  const bucket = (pid: string) => {
    const s = statusByProp.get(pid);
    if (!s) return "To Do";
    if (s === "sent" || s === "archived") return "Sent";
    return "Open";
  };
  const props = properties ?? [];
  const sent = props.filter((p) => bucket(p.id) === "Sent").length;
  const open = props.filter((p) => bucket(p.id) === "Open").length;
  const todo = props.filter((p) => bucket(p.id) === "To Do").length;

  const minutes = (visits ?? []).reduce(
    (s, v: { started_at: string; ended_at: string }) =>
      s + Math.max(0, Math.round((new Date(v.ended_at).getTime() - new Date(v.started_at).getTime()) / 60000)),
    0
  );
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const openPipeline = (recs ?? [])
    .filter((r: any) => ["suggested", "reviewed", "quoted", "pushed_to_crm"].includes(r.status))
    .reduce((s: number, r: any) => s + Number(r.estimated_value ?? 0), 0);
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const BADGE: Record<string, string> = {
    "To Do": "bg-etch-soft text-gray-500",
    Open: "bg-amber-100 text-amber-800",
    Sent: "bg-emerald-100 text-emerald-800",
  };

  return (
    <div className="space-y-8">
      <Link href="/admin" className="text-sm font-semibold text-etch-mid">
        ← Team Overview
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {pm.name}
            {pm.active === false && (
              <span className="ml-3 rounded-full bg-etch-soft px-2.5 py-1 align-middle text-[11px] font-bold text-gray-500">
                Deactivated
              </span>
            )}
          </h1>
          <p className="text-sm text-gray-500">
            {pm.email} · {formatAuditMonth(month)}
          </p>
        </div>
        <form action={setPmActive}>
          <input type="hidden" name="id" value={pm.id} />
          <input type="hidden" name="active" value={pm.active === false ? "true" : "false"} />
          <button
            type="submit"
            className="rounded-full border border-etch-soft px-4 py-2 text-xs font-bold text-gray-600 transition-transform active:scale-[0.96]"
          >
            {pm.active === false ? "Reactivate" : "Deactivate"}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Properties", value: props.length },
          { label: "Sent", value: sent },
          { label: "Open", value: open },
          { label: "To Do", value: todo },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-etch-soft p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
              {c.label}
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{c.value}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-etch-soft p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Hours On Site
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {Math.round(minutes / 6) / 10}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-etch-bright/40 bg-etch-bright/5 p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
          Open Pipeline (their properties)
        </p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums text-etch-deep dark:text-etch-bright">
          {money(openPipeline)}
        </p>
      </div>

      <section>
        <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
          Assigned Properties
        </h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-etch-soft text-[10px] uppercase tracking-wider text-gray-400">
              <th className="py-2 font-bold">Property</th>
              <th className="hidden py-2 font-bold sm:table-cell">Address</th>
              <th className="py-2 font-bold">This Month</th>
            </tr>
          </thead>
          <tbody>
            {props.map((p) => {
              const bk = bucket(p.id);
              return (
                <tr key={p.id} className="border-b border-etch-soft hover:bg-etch-soft/40">
                  <td className="py-2.5 pr-3 font-semibold">
                    <Link href={`/properties/${p.id}`} className="hover:text-etch-mid">
                      {p.name}
                    </Link>
                  </td>
                  <td className="hidden py-2.5 pr-3 text-gray-500 sm:table-cell">
                    {p.address_line_1}, {p.city}
                  </td>
                  <td className="py-2.5">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${BADGE[bk]}`}>
                      {bk}
                    </span>
                  </td>
                </tr>
              );
            })}
            {props.length === 0 && (
              <tr>
                <td colSpan={3} className="py-10 text-center text-sm text-gray-400">
                  No properties assigned.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
