"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "@/lib/dates";
import type { PropertyReminder } from "@/lib/types";
import { CheckIcon } from "./icons";

export default function Reminders({
  propertyId,
  userId,
  initialReminders,
}: {
  propertyId: string;
  userId: string;
  initialReminders: PropertyReminder[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [reminders, setReminders] = useState(initialReminders);
  const [note, setNote] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [busy, setBusy] = useState(false);

  const isOverdue = (r: PropertyReminder) =>
    !!r.due_on && !r.done_at && r.due_on < new Date().toISOString().slice(0, 10);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim() || busy) return;
    setBusy(true);
    const { data } = await supabase
      .from("property_reminders")
      .insert({
        property_id: propertyId,
        user_id: userId,
        note: note.trim(),
        due_on: dueOn || null,
      })
      .select("*")
      .single();
    if (data) setReminders((prev) => [data as PropertyReminder, ...prev]);
    setNote("");
    setDueOn("");
    setBusy(false);
    router.refresh();
  }

  async function toggleDone(r: PropertyReminder) {
    const done_at = r.done_at ? null : new Date().toISOString();
    setReminders((prev) =>
      prev.map((x) => (x.id === r.id ? { ...x, done_at } : x))
    );
    await supabase
      .from("property_reminders")
      .update({ done_at })
      .eq("id", r.id);
  }

  const open = reminders.filter((r) => !r.done_at);
  const done = reminders.filter((r) => r.done_at);

  return (
    <section className="mt-6">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
        Follow-ups
      </h2>

      <form onSubmit={add} className="mt-2 flex gap-2">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Contact wants pricing on lighting…"
          className="min-w-0 flex-1 rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
        />
        <input
          type="date"
          value={dueOn}
          onChange={(e) => setDueOn(e.target.value)}
          aria-label="Due date (optional)"
          className="w-[8.5rem] shrink-0 rounded-[5px] border border-etch-soft bg-surface px-2 py-2.5 text-sm outline-none focus:border-etch-bright"
        />
        <button
          type="submit"
          disabled={busy || !note.trim()}
          className="shrink-0 rounded-full bg-etch-bright px-4 py-2.5 text-sm font-bold text-white transition-transform active:scale-[0.96] disabled:opacity-40"
        >
          Add
        </button>
      </form>

      {open.length === 0 && done.length === 0 && (
        <p className="mt-3 text-sm text-gray-400">
          Nothing to follow up on yet.
        </p>
      )}

      <ul className="mt-2 divide-y divide-etch-soft">
        {[...open, ...done].map((r) => (
          <li key={r.id} className="flex items-start gap-3 py-2.5">
            <button
              onClick={() => toggleDone(r)}
              aria-label={r.done_at ? "Mark not done" : "Mark done"}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                r.done_at
                  ? "border-etch-bright bg-etch-bright text-white"
                  : "border-gray-300"
              }`}
            >
              {r.done_at && <CheckIcon className="h-3 w-3" />}
            </button>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm ${
                  r.done_at ? "text-gray-400 line-through" : "font-semibold"
                }`}
              >
                {r.note}
              </p>
              {r.due_on && !r.done_at && (
                <p
                  className={`mt-0.5 text-xs font-bold ${
                    isOverdue(r) ? "text-red-600" : "text-gray-400"
                  }`}
                >
                  {isOverdue(r) ? "Overdue · " : "Due "}
                  {formatDate(r.due_on)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
