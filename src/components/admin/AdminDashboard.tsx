"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import ActivityFeed from "@/components/ActivityFeed";
import AddPmForm from "@/components/admin/AddPmForm";
import PropertiesDataTable, { type PropRow } from "@/components/admin/PropertiesDataTable";
import type { ActivityEntry } from "@/lib/activity";

type Bucket = "todo" | "open" | "sent";
type Property = PropRow;
type Pm = { id: string; name: string };
type TrendPoint = { label: string; month: string; count: number };

export default function AdminDashboard({
  monthLabel,
  properties,
  pms,
  trend,
  currentMonth,
  activity,
  metrics,
  minutesByPm,
}: {
  monthLabel: string;
  properties: Property[];
  pms: Pm[];
  trend: TrendPoint[];
  currentMonth: string;
  activity: ActivityEntry[];
  metrics: { avgTurnaroundDays: number | null; hoursOnSite: number };
  minutesByPm: Record<string, number>;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Property[]>(properties);
  const [bucketFilter, setBucketFilter] = useState<Bucket | null>(null);
  const [pmFilter, setPmFilter] = useState<string | null>(null);

  const pmName = (id: string | null) =>
    pms.find((p) => p.id === id)?.name ?? "Unassigned";

  const kpis = useMemo(() => {
    const c = { total: rows.length, todo: 0, open: 0, sent: 0 };
    for (const p of rows) c[p.bucket]++;
    return c;
  }, [rows]);

  const trendMax = Math.max(1, ...trend.map((t) => t.count));

  // Per-PM rollup, busiest first.
  const perPm = useMemo(() => {
    const map = new Map<string, { todo: number; open: number; sent: number; total: number }>();
    for (const p of rows) {
      const key = p.pmId ?? "unassigned";
      const e = map.get(key) ?? { todo: 0, open: 0, sent: 0, total: 0 };
      e[p.bucket]++;
      e.total++;
      map.set(key, e);
    }
    return [...map.entries()]
      .map(([id, c]) => ({ id, name: id === "unassigned" ? "Unassigned" : pmName(id), ...c }))
      .sort((a, b) => b.total - a.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, pms]);

  async function reassign(propertyId: string, pmId: string) {
    setRows((prev) =>
      prev.map((p) => (p.id === propertyId ? { ...p, pmId } : p))
    );
    await createClient()
      .from("properties")
      .update({ assigned_pm_user_id: pmId })
      .eq("id", propertyId);
    toast.success(`Reassigned to ${pmName(pmId)}`);
    router.refresh();
  }

  async function bulkReassign(ids: string[], pmId: string) {
    setRows((prev) =>
      prev.map((p) => (ids.includes(p.id) ? { ...p, pmId } : p))
    );
    await createClient()
      .from("properties")
      .update({ assigned_pm_user_id: pmId })
      .in("id", ids);
    toast.success(
      `${ids.length} ${ids.length === 1 ? "property" : "properties"} reassigned to ${pmName(pmId)}`
    );
    router.refresh();
  }

  const hoursFor = (pmId: string) =>
    Math.round((minutesByPm[pmId] ?? 0) / 6) / 10;

  const kpiCards: { key: Bucket | "total"; label: string; value: number; tint: string }[] = [
    { key: "total", label: "Properties", value: kpis.total, tint: "text-etch-deep dark:text-etch-bright" },
    { key: "sent", label: "Sent", value: kpis.sent, tint: "text-emerald-600" },
    { key: "open", label: "Open", value: kpis.open, tint: "text-amber-600" },
    { key: "todo", label: "To Do", value: kpis.todo, tint: "text-gray-500" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">Team Overview</h1>
        <p className="text-sm font-semibold text-gray-400">{monthLabel}</p>
      </div>

      {/* KPI cards — click to drill the property table below */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((c) => {
          const active = c.key === "total" ? !bucketFilter : bucketFilter === c.key;
          return (
            <button
              key={c.key}
              onClick={() => setBucketFilter(c.key === "total" ? null : (c.key as Bucket))}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                active ? "border-etch-bright bg-etch-bright/5" : "border-etch-soft hover:bg-etch-soft/40"
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
                {c.label}
              </p>
              <p className={`mt-1 text-3xl font-extrabold tabular-nums ${c.tint}`}>
                {c.value}
              </p>
            </button>
          );
        })}
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-etch-soft p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Avg Turnaround
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {metrics.avgTurnaroundDays == null
              ? "—"
              : `${metrics.avgTurnaroundDays.toFixed(1)}d`}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">visit → report sent</p>
        </div>
        <div className="rounded-2xl border border-etch-soft p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Hours On Site
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {metrics.hoursOnSite}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">logged this month</p>
        </div>
        <div className="rounded-2xl border border-etch-soft p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Completion
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-etch-mid">
            {kpis.total ? Math.round((kpis.sent / kpis.total) * 100) : 0}%
          </p>
          <p className="mt-0.5 text-xs text-gray-500">of properties sent</p>
        </div>
        <Link
          href="/admin/pipeline"
          className="rounded-2xl border border-etch-bright/40 bg-etch-bright/5 p-4 transition-colors hover:bg-etch-bright/10"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Upsell Pipeline
          </p>
          <p className="mt-1 text-2xl font-extrabold text-etch-deep dark:text-etch-bright">
            View →
          </p>
          <p className="mt-0.5 text-xs text-gray-500">tracked opportunities</p>
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Month-over-month sent */}
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Reports Sent — Last 6 Months
          </h2>
          <div className="mt-3 flex items-end gap-3">
            {trend.map((t) => (
              <div key={t.month} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-semibold tabular-nums text-gray-400">
                  {t.count}
                </span>
                <div className="flex h-28 w-full items-end">
                  <div
                    className={`w-full rounded-t-md ${
                      t.month === currentMonth ? "bg-etch-bright" : "bg-etch-deep/15"
                    }`}
                    style={{ height: `${Math.max(4, (t.count / trendMax) * 100)}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-bold uppercase ${
                    t.month === currentMonth ? "text-etch-mid" : "text-gray-400"
                  }`}
                >
                  {t.label}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Per-PM breakdown — click a row to filter */}
        <section>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
              By Project Manager
            </h2>
            <AddPmForm />
          </div>
          <table className="mt-3 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-etch-soft text-[10px] uppercase tracking-wider text-gray-400">
                <th className="py-2 font-bold">Manager</th>
                <th className="py-2 text-right font-bold">To Do</th>
                <th className="py-2 text-right font-bold">Open</th>
                <th className="py-2 text-right font-bold">Sent</th>
                <th className="hidden py-2 text-right font-bold sm:table-cell">Hrs</th>
                <th className="py-2 pl-3 font-bold">Progress</th>
              </tr>
            </thead>
            <tbody>
              {perPm.map((pm) => {
                const pct = pm.total ? Math.round((pm.sent / pm.total) * 100) : 0;
                const active = pmFilter === pm.id;
                return (
                  <tr
                    key={pm.id}
                    onClick={() => setPmFilter(active ? null : pm.id)}
                    className={`cursor-pointer border-b border-etch-soft transition-colors hover:bg-etch-soft/40 ${
                      active ? "bg-etch-bright/5" : ""
                    }`}
                  >
                    <td className="py-2.5 font-semibold">
                      {pm.id === "unassigned" ? (
                        pm.name
                      ) : (
                        <Link
                          href={`/admin/pm/${pm.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-etch-mid"
                        >
                          {pm.name}
                        </Link>
                      )}
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-gray-500">{pm.todo}</td>
                    <td className="py-2.5 text-right tabular-nums text-amber-600">{pm.open}</td>
                    <td className="py-2.5 text-right tabular-nums text-emerald-600">{pm.sent}</td>
                    <td className="hidden py-2.5 text-right tabular-nums text-gray-500 sm:table-cell">
                      {pm.id === "unassigned" ? "—" : hoursFor(pm.id)}
                    </td>
                    <td className="py-2.5 pl-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-etch-soft">
                          <div
                            className="h-full rounded-full bg-etch-bright"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-gray-400">
                          {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {/* Property management + reassignment — shadcn/TanStack data table */}
      <PropertiesDataTable
        data={rows}
        pms={pms}
        kpis={kpis}
        statusFilter={bucketFilter}
        setStatusFilter={setBucketFilter}
        pmFilter={pmFilter}
        setPmFilter={setPmFilter}
        onReassign={reassign}
        onBulkReassign={bulkReassign}
      />

      {/* Combined activity across all managers */}
      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Team Activity
          </h2>
          <Link href="/activity" className="text-xs font-semibold text-etch-mid">
            View all →
          </Link>
        </div>
        <div className="mt-3">
          {activity.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">
              No activity logged yet.
            </p>
          ) : (
            <ActivityFeed entries={activity} showPropertyFilter />
          )}
        </div>
      </section>
    </div>
  );
}
