"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

type Item = {
  id: string;
  title: string;
  description: string;
  value: number;
  status: string;
  propertyId: string;
  propertyName: string;
  pmName: string;
};

// Sales funnel order. Legacy values map into these for display.
const STAGES = ["suggested", "reviewed", "quoted", "won", "lost"] as const;
type Stage = (typeof STAGES)[number];
const STAGE_LABEL: Record<Stage, string> = {
  suggested: "Suggested",
  reviewed: "Reviewed",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
};
const STAGE_TINT: Record<Stage, string> = {
  suggested: "text-gray-500",
  reviewed: "text-etch-mid",
  quoted: "text-amber-600",
  won: "text-emerald-600",
  lost: "text-gray-400",
};
function normalize(status: string): Stage {
  if (status === "pushed_to_crm") return "quoted";
  if (status === "dismissed") return "lost";
  return (STAGES as readonly string[]).includes(status) ? (status as Stage) : "suggested";
}
const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default function PipelineBoard({ items }: { items: Item[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Item[]>(items);
  const [stageFilter, setStageFilter] = useState<Stage | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const byStage = useMemo(() => {
    const m: Record<Stage, { count: number; value: number }> = {
      suggested: { count: 0, value: 0 },
      reviewed: { count: 0, value: 0 },
      quoted: { count: 0, value: 0 },
      won: { count: 0, value: 0 },
      lost: { count: 0, value: 0 },
    };
    for (const r of rows) {
      const s = normalize(r.status);
      m[s].count++;
      m[s].value += r.value;
    }
    return m;
  }, [rows]);

  const openValue = byStage.suggested.value + byStage.reviewed.value + byStage.quoted.value;
  const wonValue = byStage.won.value;

  const filtered = useMemo(
    () => rows.filter((r) => !stageFilter || normalize(r.status) === stageFilter)
      .sort((a, b) => b.value - a.value),
    [rows, stageFilter]
  );

  async function setStatus(id: string, status: Stage) {
    setBusy(id);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    await createClient().from("recommendations").update({ status }).eq("id", id);
    setBusy(null);
    toast.success(`Moved to ${STAGE_LABEL[status]}`);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">Upsell Pipeline</h1>
        <p className="text-sm font-semibold text-gray-400">
          {rows.length} opportunities
        </p>
      </div>

      {/* Headline value cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-2xl border border-etch-bright/40 bg-etch-bright/5 p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Open Pipeline
          </p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-etch-deep dark:text-etch-bright">
            {money(openValue)}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">Suggested + Reviewed + Quoted</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700">
            Won
          </p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums text-emerald-600">
            {money(wonValue)}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700/70">{byStage.won.count} closed</p>
        </div>
        <div className="col-span-2 rounded-2xl border border-etch-soft p-4 lg:col-span-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
            Total Identified
          </p>
          <p className="mt-1 text-3xl font-extrabold tabular-nums">
            {money(openValue + wonValue + byStage.lost.value)}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            across {rows.length} recommendations
          </p>
        </div>
      </div>

      {/* Stage funnel — click to filter */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {STAGES.map((s) => {
          const active = stageFilter === s;
          return (
            <button
              key={s}
              onClick={() => setStageFilter(active ? null : s)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active ? "border-etch-bright bg-etch-bright/5" : "border-etch-soft hover:bg-etch-soft/40"
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                {STAGE_LABEL[s]}
              </p>
              <p className={`mt-1 text-lg font-extrabold tabular-nums ${STAGE_TINT[s]}`}>
                {byStage[s].count}
              </p>
              <p className="text-xs tabular-nums text-gray-400">{money(byStage[s].value)}</p>
            </button>
          );
        })}
      </div>

      {/* Opportunities table */}
      <section>
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
          Opportunities
          {stageFilter && (
            <button
              onClick={() => setStageFilter(null)}
              className="rounded-full bg-etch-bright/10 px-2.5 py-1 text-[10px] font-bold normal-case tracking-normal text-etch-mid"
            >
              {STAGE_LABEL[stageFilter]} · clear ✕
            </button>
          )}
        </h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-etch-soft text-[10px] uppercase tracking-wider text-gray-400">
              <th className="py-2 font-bold">Opportunity</th>
              <th className="hidden py-2 font-bold md:table-cell">Property</th>
              <th className="hidden py-2 font-bold lg:table-cell">PM</th>
              <th className="py-2 text-right font-bold">Value</th>
              <th className="py-2 pl-3 font-bold">Stage</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b border-etch-soft hover:bg-etch-soft/40">
                <td className="py-2.5 pr-3">
                  <p className="font-semibold">{r.title}</p>
                  <p className="line-clamp-1 text-xs text-gray-500 md:hidden">
                    {r.propertyName}
                  </p>
                </td>
                <td className="hidden py-2.5 pr-3 md:table-cell">
                  <Link href={`/properties/${r.propertyId}`} className="text-gray-500 hover:text-etch-mid">
                    {r.propertyName}
                  </Link>
                </td>
                <td className="hidden py-2.5 pr-3 text-gray-500 lg:table-cell">{r.pmName}</td>
                <td className="py-2.5 pr-3 text-right font-bold tabular-nums">{money(r.value)}</td>
                <td className="py-2.5 pl-3">
                  <select
                    value={normalize(r.status)}
                    disabled={busy === r.id}
                    onChange={(e) => setStatus(r.id, e.target.value as Stage)}
                    className="rounded-[5px] border border-etch-soft bg-surface px-2 py-1.5 text-sm outline-none focus:border-etch-bright disabled:opacity-50"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-sm text-gray-400">
                  No opportunities in this stage.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
