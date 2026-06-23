"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AutoTextarea from "./AutoTextarea";

const FIELDS = [
  {
    key: "owner_interests" as const,
    label: "What the contact cares about",
    placeholder:
      "Loves seasonal color, hates leaf litter on the patio, asked about a fire pit twice…",
  },
  {
    key: "opportunity_notes" as const,
    label: "Enhancement Opportunities",
    placeholder:
      "Lighting package for the entry, drip conversion, back patio expansion next spring…",
  },
];

/** Owner-profile fields, autosaved. These also feed the AI report copy so
 *  enhancement recommendations match what the owner actually wants. */
export default function OwnerNotes({
  propertyId,
  initial,
}: {
  propertyId: string;
  initial: { owner_interests: string | null; opportunity_notes: string | null };
}) {
  const supabase = createClient();
  const [values, setValues] = useState({
    owner_interests: initial.owner_interests ?? "",
    opportunity_notes: initial.opportunity_notes ?? "",
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function save(key: (typeof FIELDS)[number]["key"], value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await supabase
        .from("properties")
        .update({ [key]: value.trim() || null })
        .eq("id", propertyId);
    }, 800);
  }

  return (
    <section className="mt-6">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
        Contact Profile
      </h2>
      {FIELDS.map((f) => (
        <div key={f.key} className="mt-2.5">
          <p className="mb-1 text-xs font-bold text-gray-500">{f.label}</p>
          <AutoTextarea
            value={values[f.key]}
            onChange={(e) => save(f.key, e.target.value)}
            rows={2}
            placeholder={f.placeholder}
            className="w-full rounded-xl border border-etch-soft bg-surface p-3 text-sm leading-relaxed outline-none focus:border-etch-bright"
          />
        </div>
      ))}
    </section>
  );
}
