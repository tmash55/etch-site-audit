"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/dates";

/** Schedule the next audit for a property on a date (optionally with a
 *  reason). Pins the property under "Upcoming" on the dashboard. */
export default function ScheduleAudit({
  propertyId,
  initialDate,
  initialNote,
}: {
  propertyId: string;
  initialDate: string | null;
  initialNote: string | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [date, setDate] = useState<string | null>(initialDate);
  const [note, setNote] = useState<string | null>(initialNote);
  const [editing, setEditing] = useState(false);
  const [draftDate, setDraftDate] = useState(initialDate ?? "");
  const [draftNote, setDraftNote] = useState(initialNote ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!draftDate || busy) return;
    setBusy(true);
    await supabase
      .from("properties")
      .update({
        next_audit_on: draftDate,
        next_audit_note: draftNote.trim() || null,
      })
      .eq("id", propertyId);
    setDate(draftDate);
    setNote(draftNote.trim() || null);
    setEditing(false);
    setBusy(false);
    router.refresh();
  }

  async function clear() {
    setBusy(true);
    await supabase
      .from("properties")
      .update({ next_audit_on: null, next_audit_note: null })
      .eq("id", propertyId);
    setDate(null);
    setNote(null);
    setDraftDate("");
    setDraftNote("");
    setEditing(false);
    setBusy(false);
    router.refresh();
  }

  return (
    <section className="mt-6">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
        Scheduled Audit
      </h2>

      {date && !editing ? (
        <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-etch-soft p-4">
          <div className="min-w-0">
            <p className="font-bold text-etch-mid">{formatDate(date)}</p>
            {note && (
              <p className="mt-0.5 text-sm text-gray-500">{note}</p>
            )}
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button
              onClick={() => setEditing(true)}
              className="rounded-full border border-etch-soft px-3.5 py-1.5 text-xs font-bold text-gray-600 transition-transform active:scale-[0.95]"
            >
              Edit
            </button>
            <button
              onClick={clear}
              disabled={busy}
              className="rounded-full border border-etch-soft px-3.5 py-1.5 text-xs font-bold text-gray-500 transition-transform active:scale-[0.95] disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>
      ) : editing || !date ? (
        <div className="mt-2 space-y-2">
          <input
            type="date"
            value={draftDate}
            onChange={(e) => setDraftDate(e.target.value)}
            className="w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
          />
          <input
            type="text"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="Why? e.g. Josh has a party this weekend"
            className="w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
          />
          <div className="flex gap-2">
            <button
              onClick={save}
              disabled={busy || !draftDate}
              className="flex-1 rounded-full bg-etch-bright py-2.5 text-sm font-bold text-white transition-transform active:scale-[0.97] disabled:opacity-40"
            >
              {busy ? "Saving…" : "Schedule"}
            </button>
            {date && (
              <button
                onClick={() => setEditing(false)}
                className="rounded-full border border-etch-soft px-5 py-2.5 text-sm font-bold text-gray-500"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
