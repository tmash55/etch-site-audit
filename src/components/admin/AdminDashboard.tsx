"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ActivityFeed from "@/components/ActivityFeed";
import AddPmForm from "@/components/admin/AddPmForm";
import type { ActivityEntry } from "@/lib/activity";

type Bucket = "todo" | "open" | "sent";
type Property = {
  id: string;
  name: string;
  address: string;
  city: string;
  pmId: string | null;
  bucket: Bucket;
  coverUrl: string | null;
};
type SortKey = "name" | "status" | "pm";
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
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [reassigning, setReassigning] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPm, setBulkPm] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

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
    const out = rows.filter((p) => {
      if (bucketFilter && p.bucket !== bucketFilter) return false;
      if (pmFilter && (p.pmId ?? "unassigned") !== pmFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.address.toLowerCase().includes(q))
        return false;
      return true;
    });
    const order: Record<Bucket, number> = { todo: 0, open: 1, sent: 2 };
    out.sort((a, b) => {
      if (sortKey === "status") return order[a.bucket] - order[b.bucket] || a.name.localeCompare(b.name);
      if (sortKey === "pm") return pmName(a.pmId).localeCompare(pmName(b.pmId)) || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, bucketFilter, pmFilter, query, sortKey]);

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

  function toggleSel(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulkReassign() {
    if (!bulkPm || selected.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    const ids = [...selected];
    setRows((prev) =>
      prev.map((p) => (selected.has(p.id) ? { ...p, pmId: bulkPm } : p))
    );
    await createClient()
      .from("properties")
      .update({ assigned_pm_user_id: bulkPm })
      .in("id", ids);
    setSelected(new Set());
    setBulkPm("");
    setBulkBusy(false);
    router.refresh();
  }

  function exportCsv() {
    const head = ["Property", "Address", "Status", "Assigned PM"];
    const lines = filtered.map((p) =>
      [p.name, p.address, BUCKET_LABEL[p.bucket], pmName(p.pmId)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [head.join(","), ...lines].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `etch-properties-${currentMonth}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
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

      {/* Property management + reassignment (the drill-down target) */}
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Properties
          </h2>
          <p className="text-sm font-semibold tabular-nums text-gray-400">
            {filtered.length}
            {filtered.length !== rows.length && (
              <span className="text-gray-300"> / {rows.length}</span>
            )}
          </p>
        </div>

        {/* Filter toolbar */}
        <div className="rounded-2xl border border-etch-soft p-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status segmented pills */}
            <div className="flex items-center gap-1 rounded-full bg-etch-soft p-1">
              {([null, "todo", "open", "sent"] as const).map((b) => {
                const active = bucketFilter === b;
                const label =
                  b === null ? "All" : BUCKET_LABEL[b];
                const count =
                  b === null ? rows.length : kpis[b];
                return (
                  <button
                    key={b ?? "all"}
                    onClick={() => setBucketFilter(b)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      active ? "bg-surface text-etch-ink shadow-sm" : "text-gray-500"
                    }`}
                  >
                    {b && <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[b]}`} />}
                    {label}
                    <span className="tabular-nums text-gray-400">{count}</span>
                  </button>
                );
              })}
            </div>

            <select
              value={pmFilter ?? ""}
              onChange={(e) => setPmFilter(e.target.value || null)}
              className="rounded-full border border-etch-soft bg-surface px-3.5 py-2 text-xs font-semibold outline-none focus:border-etch-bright"
            >
              <option value="">All managers</option>
              {pms.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name}
                </option>
              ))}
            </select>

            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded-full border border-etch-soft bg-surface px-3.5 py-2 text-xs font-semibold outline-none focus:border-etch-bright"
            >
              <option value="name">Sort: Name</option>
              <option value="status">Sort: Status</option>
              <option value="pm">Sort: Manager</option>
            </select>

            <div className="relative min-w-[180px] flex-1">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or address…"
                className="w-full rounded-full border border-etch-soft bg-surface px-4 py-2 text-sm outline-none focus:border-etch-bright"
              />
            </div>

            <button
              onClick={exportCsv}
              className="shrink-0 rounded-full border border-etch-soft px-4 py-2 text-xs font-bold text-gray-600 transition-transform active:scale-[0.96] hover:border-etch-bright hover:text-etch-mid"
            >
              Export CSV
            </button>

            {(bucketFilter || pmFilter || query) && (
              <button
                onClick={() => {
                  setBucketFilter(null);
                  setPmFilter(null);
                  setQuery("");
                }}
                className="shrink-0 text-xs font-bold uppercase tracking-wider text-etch-mid"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-2xl border border-etch-soft">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-etch-soft bg-etch-soft/40 text-[10px] uppercase tracking-wider text-gray-400">
                <th className="w-10 py-2.5 pl-4">
                  <input
                    type="checkbox"
                    aria-label="Select all shown"
                    className="h-4 w-4 accent-etch-bright align-middle"
                    checked={filtered.length > 0 && filtered.every((p) => selected.has(p.id))}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? new Set(filtered.map((p) => p.id)) : new Set()
                      )
                    }
                  />
                </th>
                <th className="py-2.5 font-bold">Property</th>
                <th className="hidden py-2.5 font-bold lg:table-cell">Address</th>
                <th className="py-2.5 font-bold">Status</th>
                <th className="py-2.5 pr-4 font-bold">Manager</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr
                  key={p.id}
                  className={`border-b border-etch-soft transition-colors last:border-0 ${
                    selected.has(p.id) ? "bg-etch-bright/5" : "hover:bg-etch-soft/40"
                  }`}
                >
                  <td className="py-2.5 pl-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.name}`}
                      className="h-4 w-4 accent-etch-bright align-middle"
                      checked={selected.has(p.id)}
                      onChange={() => toggleSel(p.id)}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <Link href={`/properties/${p.id}`} className="group flex items-center gap-2.5">
                      {p.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.coverUrl} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-etch-bright/15 text-xs font-extrabold text-etch-mid">
                          {p.name.replace(/^TEST · /, "").charAt(0)}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:text-etch-mid">
                          {p.name}
                        </span>
                        <span className="block truncate text-xs text-gray-400 lg:hidden">
                          {p.city}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden py-2 pr-3 text-gray-500 lg:table-cell">
                    {p.address}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${BUCKET_BADGE[p.bucket]}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${BUCKET_DOT[p.bucket]}`} />
                      {BUCKET_LABEL[p.bucket]}
                    </span>
                  </td>
                  <td className="py-2 pr-4">
                    <select
                      value={p.pmId ?? ""}
                      disabled={reassigning === p.id}
                      onChange={(e) => reassign(p.id, e.target.value)}
                      className="max-w-[170px] rounded-[5px] border border-etch-soft bg-surface px-2 py-1.5 text-sm outline-none focus:border-etch-bright disabled:opacity-50"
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
                  <td colSpan={5} className="py-12 text-center text-sm text-gray-400">
                    No properties match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bulk reassignment bar */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-etch-soft bg-surface/95 px-4 py-3 backdrop-blur safe-bottom">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-0 lg:px-4">
            <p className="text-sm font-bold">{selected.size} selected</p>
            <select
              value={bulkPm}
              onChange={(e) => setBulkPm(e.target.value)}
              className="rounded-[5px] border border-etch-soft bg-surface px-3 py-2 text-sm outline-none focus:border-etch-bright"
            >
              <option value="">Assign to…</option>
              {pms.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.name}
                </option>
              ))}
            </select>
            <button
              onClick={bulkReassign}
              disabled={!bulkPm || bulkBusy}
              className="rounded-full bg-etch-bright px-5 py-2 text-sm font-bold text-white transition-transform active:scale-[0.96] disabled:opacity-40"
            >
              {bulkBusy ? "Assigning…" : `Reassign ${selected.size}`}
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="text-xs font-bold uppercase tracking-wider text-gray-400"
            >
              Clear
            </button>
          </div>
        </div>
      )}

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
