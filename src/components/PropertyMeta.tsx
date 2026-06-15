"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Tag } from "@/lib/types";
import { XIcon } from "@/components/icons";

/** Property-level tags (e.g. "A Client") and free-form notes, edited inline. */
export default function PropertyMeta({
  propertyId,
  initialTags,
  allTags,
  initialNotes,
}: {
  propertyId: string;
  initialTags: Tag[];
  allTags: Tag[];
  initialNotes: string | null;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [tags, setTags] = useState<Tag[]>(initialTags);
  const [known, setKnown] = useState<Tag[]>(allTags);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notesStatus, setNotesStatus] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function addTag(name: string) {
    const clean = name.trim();
    if (!clean) return;
    setError(null);
    if (tags.some((t) => t.name.toLowerCase() === clean.toLowerCase())) {
      setDraft("");
      return;
    }

    // Reuse an existing tag by name, otherwise create it.
    let tag = known.find((t) => t.name.toLowerCase() === clean.toLowerCase());
    if (!tag) {
      const { data, error: insErr } = await supabase
        .from("tags")
        .insert({ name: clean })
        .select("id, name")
        .single();
      if (insErr || !data) {
        setError("Could not create that tag. Try again.");
        return;
      }
      tag = data;
      setKnown((prev) => [...prev, data]);
    }

    const { error: linkErr } = await supabase
      .from("property_tags")
      .insert({ property_id: propertyId, tag_id: tag.id });
    if (linkErr) {
      setError("Could not add that tag. Try again.");
      return;
    }
    setTags((prev) => [...prev, tag!]);
    setDraft("");
    router.refresh();
  }

  async function removeTag(tag: Tag) {
    setTags((prev) => prev.filter((t) => t.id !== tag.id));
    await supabase
      .from("property_tags")
      .delete()
      .eq("property_id", propertyId)
      .eq("tag_id", tag.id);
    router.refresh();
  }

  function saveNotes(value: string) {
    setNotesStatus("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await supabase
        .from("properties")
        .update({ notes: value.trim() || null })
        .eq("id", propertyId);
      setNotesStatus("saved");
      setTimeout(() => setNotesStatus("idle"), 1500);
    }, 800);
  }

  const suggestions = known.filter(
    (t) => !tags.some((mine) => mine.id === t.id)
  );

  return (
    <div className="mt-6 space-y-5">
      <div>
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Tags
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 rounded-full bg-etch-bright/10 py-1 pl-3 pr-1.5 text-xs font-semibold text-etch-deep dark:text-etch-bright"
            >
              {tag.name}
              <button
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tag.name}`}
                className="rounded-full p-0.5 text-etch-mid transition-transform active:scale-[0.9]"
              >
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          ))}

          {adding ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTag(draft);
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                autoFocus
                list="tag-suggestions"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                  if (!draft.trim()) setAdding(false);
                }}
                placeholder="Tag name"
                className="w-32 rounded-full border border-etch-bright px-3 py-1 text-xs font-semibold outline-none"
              />
              <datalist id="tag-suggestions">
                {suggestions.map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
              </datalist>
              <button
                type="submit"
                className="rounded-full bg-etch-bright px-3 py-1 text-xs font-semibold text-white transition-transform active:scale-[0.95]"
              >
                Add
              </button>
            </form>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs font-semibold text-gray-500 transition-transform active:scale-[0.95]"
            >
              + Tag
            </button>
          )}
        </div>
        {suggestions.length > 0 && adding && (
          <p className="mt-1.5 text-xs text-gray-400">
            Existing: {suggestions.slice(0, 6).map((t) => t.name).join(", ")}
          </p>
        )}
        {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
            Property Notes
          </h2>
          <span className="text-[10px] uppercase tracking-wider text-gray-400">
            {notesStatus === "saving"
              ? "Saving…"
              : notesStatus === "saved"
                ? "Saved"
                : ""}
          </span>
        </div>
        <textarea
          defaultValue={initialNotes ?? ""}
          onChange={(e) => saveNotes(e.target.value)}
          placeholder="Gate codes, contact preferences, crew notes — anything the team should know about this property."
          rows={3}
          className="mt-2 w-full rounded-xl border border-etch-soft p-3 text-sm leading-relaxed outline-none focus:border-etch-bright"
        />
      </div>
    </div>
  );
}
