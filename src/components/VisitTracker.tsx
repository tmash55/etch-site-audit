"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate, formatTime } from "@/lib/dates";
import type { PropertyVisit } from "@/lib/types";
import AutoTextarea from "./AutoTextarea";
import { CheckIcon } from "./icons";

function minutesBetween(a: string, b: string): number {
  return Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
}

function Elapsed({ since }: { since: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = new Date(since).getTime();
    const update = () => setSecs(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [since]);
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {mm}:{ss}
    </span>
  );
}

export default function VisitTracker({
  propertyId,
  userId,
  activeVisit,
  recentVisits,
}: {
  propertyId: string;
  userId: string;
  activeVisit: PropertyVisit | null;
  recentVisits: PropertyVisit[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [visit, setVisit] = useState<PropertyVisit | null>(activeVisit);
  // After ending a visit, the notes form stays up for that visit.
  const [endedVisit, setEndedVisit] = useState<PropertyVisit | null>(null);
  const [notes, setNotes] = useState("");
  const [talked, setTalked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function startVisit() {
    setBusy(true);
    const { data } = await supabase
      .from("property_visits")
      .insert({ property_id: propertyId, user_id: userId })
      .select("*")
      .single();
    if (data) setVisit(data as PropertyVisit);
    setBusy(false);
  }

  async function endVisit() {
    if (!visit) return;
    setBusy(true);
    const endedAt = new Date().toISOString();
    await supabase
      .from("property_visits")
      .update({ ended_at: endedAt })
      .eq("id", visit.id);
    setEndedVisit({ ...visit, ended_at: endedAt });
    setVisit(null);
    setBusy(false);
  }

  async function saveVisitNotes(cancelled = false) {
    if (!endedVisit) return;
    setBusy(true);
    await supabase
      .from("property_visits")
      .update({
        notes: notes.trim() || null,
        talked_to_owner: cancelled ? false : talked,
        cancelled,
      })
      .eq("id", endedVisit.id);
    setEndedVisit(null);
    setNotes("");
    setTalked(false);
    setBusy(false);
    router.refresh();
  }

  return (
    <section className="mt-6">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
        Visits
      </h2>

      {visit ? (
        <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border-2 border-etch-bright bg-etch-bright/5 p-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-etch-mid">
              On site
            </p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight">
              <Elapsed since={visit.started_at} />
            </p>
          </div>
          <button
            onClick={endVisit}
            disabled={busy}
            className="rounded-full bg-etch-deep px-6 py-3 text-sm font-bold text-white transition-transform active:scale-[0.96] disabled:opacity-50"
          >
            End Visit
          </button>
        </div>
      ) : endedVisit ? (
        <div className="mt-2 rounded-2xl border border-etch-soft p-4">
          <p className="text-sm font-bold">
            Visit logged —{" "}
            {minutesBetween(endedVisit.started_at, endedVisit.ended_at!)} min.
            What happened?
          </p>
          <AutoTextarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Talked to the contact about… noticed… they asked for…"
            className="mt-2 w-full rounded-[5px] border border-etch-soft bg-surface p-3 text-base outline-none focus:border-etch-bright"
          />
          <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={talked}
              onChange={(e) => setTalked(e.target.checked)}
              className="h-4 w-4 accent-etch-bright"
            />
            Talked to the contact
          </label>
          <button
            onClick={() => saveVisitNotes(false)}
            disabled={busy}
            className="mt-3 w-full rounded-full bg-etch-bright py-3 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            Save Visit
          </button>
          <button
            onClick={() => saveVisitNotes(true)}
            disabled={busy}
            className="mt-2 w-full rounded-full border border-etch-soft py-2.5 text-sm font-semibold text-gray-500 transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            Visit was cancelled
          </button>
        </div>
      ) : (
        <button
          onClick={startVisit}
          disabled={busy}
          className="mt-2 w-full rounded-full border-2 border-etch-bright py-3 text-sm font-bold text-etch-mid transition-transform active:scale-[0.98] disabled:opacity-50"
        >
          Start Visit Timer
        </button>
      )}

      {recentVisits.length > 0 && (
        <ul className="mt-3 divide-y divide-etch-soft">
          {recentVisits.map((v) => (
            <li key={v.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-bold">
                  {formatDate(v.started_at)}
                  <span className="ml-2 font-semibold text-gray-400">
                    {formatTime(v.started_at)}
                  </span>
                </p>
                {v.cancelled ? (
                  <span className="shrink-0 rounded-full bg-etch-soft px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Cancelled
                  </span>
                ) : (
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-etch-mid">
                    {v.ended_at ? `${minutesBetween(v.started_at, v.ended_at)} min` : "—"}
                  </p>
                )}
              </div>
              {!v.cancelled && v.talked_to_owner && (
                <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-etch-mid">
                  <CheckIcon className="h-3 w-3" /> Talked to contact
                </p>
              )}
              {v.notes && (
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-500">
                  {v.notes}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
