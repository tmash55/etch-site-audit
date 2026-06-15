"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ActivityFeed from "@/components/ActivityFeed";
import type { ActivityEntry } from "@/lib/activity";

type Bucket = "todo" | "open" | "sent";
type Property = {
  id: string;
  name: string;
  address: string;
  pmId: string | null;
  bucket: Bucket;
};
type Pm = { id: string; name: string };
type TrendPoint = { label: string; month: string; count: number };

const BUCKET_LABEL: Record<Bucket, string> = {
  todo: "To Do",
  open: "Open",
  sent: "Sent",
};
const BUCKET_DOT: Record<Bucket, string> = {
  todo: "bg-gray-300",
  open: "bg-amber-400",
  sent: "bg-emerald-500",
};
const BUCKET_BADGE: Record<Bucket, string> = {
  todo: "bg-etch-soft text-gray-500",
  open: "bg-amber-100 text-amber-800",
  sent: "bg-emerald-100 text-emerald-800",
};

export default function AdminDashboard({
  monthLabel,
  properties,
  pms,
  trend,
  currentMonth,
  activity,
}: {
  monthLabel: string;
  properties: Property[];
  pms: Pm[];
  trend: TrendPoint[];
  currentMonth: string;
  activity: ActivityEntry[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Property[]>(properties);
  const [bucketFilter, setBucketFilter] = useState<Bucket | null>(null);
  const [pmFilter, setPmFilter] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [reassigning, setReassigning] = useState<string | null>(null);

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((p) => {
      if (bucketFilter && p.bucket !== bucketFilter) return false;
      if (pmFilter && (p.pmId ?? "unassigned") !== pmFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.address.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [rows, bucketFilter, pmFilter, query]);

  async function reassign(propertyId: string, pmId: string) {
    setReassigning(propertyId);
    setRows((prev) =>
      prev.map((p) => (p.id === propertyId ? { ...p, pmId } : p))
    );
    await createClient()
      .from("properties")
      .update({ assigned_pm_user_id: pmId })
      .eq("id", propertyId);
    setReassigning(null);
    router.refresh();
  }

  const filterLabel = [
    bucketFilter ? BUCKET_LABEL[bucketFilter] : null,
    pmFilter ? pmName(pmFilter === "unassigned" ? null : pmFilter) : null,
  ]
    .filter(Boolean)
    .join(" · ");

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
          <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            By Project Manager
          </h2>
          <table className="mt-3 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-etch-soft text-[10px] uppercase tracking-wider text-gray-400">
                <th className="py-2 font-bold">Manager</th>
                <th className="py-2 text-right font-bold">To Do</th>
                <th className="py-2 text-right font-bold">Open</th>
                <th className="py-2 text-right font-bold">Sent</th>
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
                    <td className="py-2.5 font-semibold">{pm.name}</td>
                    <td className="py-2.5 text-right tabular-nums text-gray-500">{pm.todo}</td>
                    <td className="py-2.5 text-right tabular-nums text-amber-600">{pm.open}</td>
                    <td className="py-2.5 text-right tabular-nums text-emerald-600">{pm.sent}</td>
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

      {/* Property management + reassignment (the drill-down target) */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Properties
            {filterLabel && (
              <button
                onClick={() => {
                  setBucketFilter(null);
                  setPmFilter(null);
                }}
                className="rounded-full bg-etch-bright/10 px-2.5 py-1 text-[10px] font-bold normal-case tracking-normal text-etch-mid"
              >
                {filterLabel} · clear ✕
              </button>
            )}
          </h2>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search properties…"
            className="w-full max-w-xs rounded-[5px] border border-etch-soft bg-surface px-3 py-2 text-sm outline-none focus:border-etch-bright"
          />
        </div>

        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-etch-soft text-[10px] uppercase tracking-wider text-gray-400">
              <th className="py-2 font-bold">Property</th>
              <th className="hidden py-2 font-bold sm:table-cell">Address</th>
              <th className="py-2 font-bold">This Month</th>
              <th className="py-2 font-bold">Assigned PM</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-b border-etch-soft hover:bg-etch-soft/40">
                <td className="py-2.5 pr-3 font-semibold">
                  <Link href={`/properties/${p.id}`} className="hover:text-etch-mid">
                    {p.name}
                  </Link>
                </td>
                <td className="hidden py-2.5 pr-3 text-gray-500 sm:table-cell">
                  {p.address}
                </td>
                <td className="py-2.5 pr-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${BUCKET_BADGE[p.bucket]}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[p.bucket]}`} />
                    {BUCKET_LABEL[p.bucket]}
                  </span>
                </td>
                <td className="py-2.5">
                  <select
                    value={p.pmId ?? ""}
                    disabled={reassigning === p.id}
                    onChange={(e) => reassign(p.id, e.target.value)}
                    className="max-w-[180px] rounded-[5px] border border-etch-soft bg-surface px-2 py-1.5 text-sm outline-none focus:border-etch-bright disabled:opacity-50"
                  >
                    <option value="" disabled>
                      Unassigned
                    </option>
                    {pms.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pm.name}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-sm text-gray-400">
                  No properties match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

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
