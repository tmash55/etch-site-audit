"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Audit, Property } from "@/lib/types";
import { CheckIcon, PhotoIcon, SearchIcon, XIcon } from "@/components/icons";

type StatusGroup = "in_progress" | "ready" | "todo" | "sent";

// Display order: resumable work first, one-tap finishes next, fresh starts,
// then done. Mirrors how a PM triages a month.
const GROUP_ORDER: StatusGroup[] = ["in_progress", "ready", "todo", "sent"];

const GROUP_LABELS: Record<StatusGroup, string> = {
  in_progress: "In Progress",
  ready: "Ready to Send",
  todo: "To Do",
  sent: "Sent",
};

const GROUP_DOT: Record<StatusGroup, string> = {
  todo: "border-2 border-gray-300 bg-transparent",
  in_progress: "bg-amber-400",
  ready: "bg-etch-bright",
  sent: "bg-emerald-500",
};

function groupFor(audit: Audit | undefined): StatusGroup {
  if (!audit) return "todo";
  if (audit.status === "sent" || audit.status === "archived") return "sent";
  if (audit.status === "approved") return "ready";
  return "in_progress";
}

// komoot-style row badges: status readable at a glance, not buried in text.
function statusBadge(audit: Audit | undefined): { label: string; cls: string } {
  if (!audit) return { label: "To Do", cls: "bg-etch-soft text-gray-500" };
  switch (audit.status) {
    case "draft":
      return { label: "Draft", cls: "bg-amber-100 text-amber-800" };
    case "generated":
    case "pending_approval":
      return { label: "In Review", cls: "bg-etch-bright/15 text-etch-mid" };
    case "approved":
      return {
        label: "Ready",
        cls: "bg-etch-deep/10 text-etch-deep dark:bg-etch-bright/15 dark:text-etch-bright",
      };
    default:
      return { label: "Sent", cls: "bg-emerald-100 text-emerald-800" };
  }
}

function SelectCircle({ on }: { on: boolean }) {
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
        on
          ? "border-etch-bright bg-etch-bright text-white"
          : "border-gray-300 bg-transparent"
      }`}
      aria-hidden
    >
      {on && <CheckIcon className="h-3.5 w-3.5" />}
    </span>
  );
}

export default function PropertyList({
  properties,
  auditsByProperty,
  tagsByProperty,
  photoByProperty = {},
}: {
  properties: Property[];
  auditsByProperty: Record<string, Audit>;
  tagsByProperty: Record<string, string[]>;
  photoByProperty?: Record<string, string>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<StatusGroup | null>(null);

  // Bulk tagging: select rows, then apply a tag to all of them.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Optimistic overlays of tags added / removed this session (props lag refresh).
  const [extraTags, setExtraTags] = useState<Record<string, string[]>>({});
  const [removedTags, setRemovedTags] = useState<Record<string, string[]>>({});
  const [tagMode, setTagMode] = useState<"add" | "remove">("add");
  const [newTag, setNewTag] = useState("");
  const [applying, setApplying] = useState(false);
  const [justApplied, setJustApplied] = useState<string | null>(null);

  const tagsFor = (id: string): string[] => {
    const removed = new Set(removedTags[id] ?? []);
    return [
      ...new Set([...(tagsByProperty[id] ?? []), ...(extraTags[id] ?? [])]),
    ]
      .filter((t) => !removed.has(t))
      .sort();
  };

  // Tags present on at least one selected property (the removable set).
  const removableTags = useMemo(() => {
    const set = new Set<string>();
    for (const id of selected) for (const t of tagsFor(id)) set.add(t);
    return [...set].sort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, tagsByProperty, extraTags, removedTags]);

  const allTags = useMemo(
    () =>
      [
        ...new Set(
          properties.flatMap((p) => [
            ...(tagsByProperty[p.id] ?? []),
            ...(extraTags[p.id] ?? []),
          ])
        ),
      ].sort(),
    [properties, tagsByProperty, extraTags]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<StatusGroup, number> = {
      in_progress: 0,
      ready: 0,
      todo: 0,
      sent: 0,
    };
    for (const p of properties) counts[groupFor(auditsByProperty[p.id])]++;
    return counts;
  }, [properties, auditsByProperty]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return properties.filter((p) => {
      if (activeGroup && groupFor(auditsByProperty[p.id]) !== activeGroup) {
        return false;
      }
      if (activeTag && !tagsFor(p.id).includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.address_line_1.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        tagsFor(p.id).some((t) => t.toLowerCase().includes(q))
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [properties, query, activeTag, activeGroup, auditsByProperty, tagsByProperty, extraTags, removedTags]);

  const sections = useMemo(() => {
    const byGroup = new Map<StatusGroup, Property[]>();
    for (const p of filtered) {
      const g = groupFor(auditsByProperty[p.id]);
      if (!byGroup.has(g)) byGroup.set(g, []);
      byGroup.get(g)!.push(p);
    }
    return GROUP_ORDER.filter((g) => byGroup.has(g)).map((g) => ({
      group: g,
      items: byGroup.get(g)!,
    }));
  }, [filtered, auditsByProperty]);

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
    setNewTag("");
    setTagMode("add");
  }

  async function applyTag(rawName: string) {
    const name = rawName.trim();
    if (!name || selected.size === 0 || applying) return;
    setApplying(true);
    try {
      const supabase = createClient();
      // Find-or-create the tag by name (name is unique).
      let { data: tag } = await supabase
        .from("tags")
        .select("id, name")
        .ilike("name", name)
        .maybeSingle();
      if (!tag) {
        const { data: created, error } = await supabase
          .from("tags")
          .insert({ name })
          .select("id, name")
          .single();
        if (error || !created) throw error ?? new Error("tag insert failed");
        tag = created;
      }
      const ids = [...selected];
      const { error: linkError } = await supabase.from("property_tags").upsert(
        ids.map((property_id) => ({ property_id, tag_id: tag!.id })),
        { onConflict: "property_id,tag_id", ignoreDuplicates: true }
      );
      if (linkError) throw linkError;

      setExtraTags((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = [...new Set([...(next[id] ?? []), tag!.name])];
        }
        return next;
      });
      // Re-adding clears any pending removal of the same tag.
      setRemovedTags((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = (next[id] ?? []).filter((t) => t !== tag!.name);
        }
        return next;
      });
      setNewTag("");
      setJustApplied(`"${tag.name}" added to ${ids.length} propert${ids.length === 1 ? "y" : "ies"}`);
      setTimeout(() => setJustApplied(null), 2500);
      router.refresh();
    } catch {
      setJustApplied("Tagging failed — check your connection and retry");
      setTimeout(() => setJustApplied(null), 3000);
    } finally {
      setApplying(false);
    }
  }

  async function removeTag(name: string) {
    if (selected.size === 0 || applying) return;
    setApplying(true);
    try {
      const supabase = createClient();
      const { data: tag } = await supabase
        .from("tags")
        .select("id, name")
        .ilike("name", name)
        .maybeSingle();
      if (!tag) throw new Error("tag not found");
      const ids = [...selected];
      const { error } = await supabase
        .from("property_tags")
        .delete()
        .eq("tag_id", tag.id)
        .in("property_id", ids);
      if (error) throw error;

      setRemovedTags((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = [...new Set([...(next[id] ?? []), tag.name])];
        }
        return next;
      });
      setExtraTags((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = (next[id] ?? []).filter((t) => t !== tag.name);
        }
        return next;
      });
      setJustApplied(`"${tag.name}" removed from ${ids.length} propert${ids.length === 1 ? "y" : "ies"}`);
      setTimeout(() => setJustApplied(null), 2500);
      router.refresh();
    } catch {
      setJustApplied("Removing failed — check your connection and retry");
      setTimeout(() => setJustApplied(null), 3000);
    } finally {
      setApplying(false);
    }
  }

  if (properties.length === 0) {
    return (
      <div className="flex flex-col items-center py-14 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-etch-bright/10 text-etch-mid">
          <PhotoIcon className="h-7 w-7" />
        </span>
        <p className="mt-4 font-bold">No properties yet</p>
        <p className="mt-1 max-w-[240px] text-sm text-gray-500">
          Import your property list and start your first walk-through.
        </p>
        <Link
          href="/properties/new"
          className="mt-5 rounded-full bg-etch-bright px-6 py-3 text-sm font-bold text-white transition-transform active:scale-[0.97]"
        >
          Add a Property
        </Link>
        <Link
          href="/import"
          className="mt-3 text-xs font-semibold uppercase tracking-wider text-gray-400"
        >
          or import from CSV
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar: search collapses to an icon; status pills share the row */}
      {searchOpen ? (
        <div className="mb-3 flex items-center gap-2 rounded-full border-2 border-etch-bright bg-surface pl-4 pr-2">
          <SearchIcon className="h-4 w-4 shrink-0 text-etch-mid" />
          <input
            autoFocus
            type="search"
            placeholder="Search properties…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
          />
          <button
            onClick={() => {
              setQuery("");
              setSearchOpen(false);
            }}
            aria-label="Close search"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 transition-transform active:scale-[0.9]"
          >
            <XIcon />
          </button>
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-2">
          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search properties"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-etch-soft text-etch-mid transition-transform active:scale-[0.95]"
          >
            <SearchIcon className="h-5 w-5" />
          </button>
          <div className="no-scrollbar -my-1 min-w-0 flex-1 overflow-x-auto py-1">
            <div className="flex w-max gap-1.5">
              <button
                onClick={() => setActiveGroup(null)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-[0.95] ${
                  activeGroup === null
                    ? "bg-etch-deep text-white"
                    : "bg-etch-soft text-gray-600"
                }`}
              >
                All {properties.length}
              </button>
              {GROUP_ORDER.map((g) =>
                groupCounts[g] === 0 ? null : (
                  <button
                    key={g}
                    onClick={() => setActiveGroup(activeGroup === g ? null : g)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-[0.95] ${
                      activeGroup === g
                        ? "bg-etch-deep text-white"
                        : "bg-etch-soft text-gray-600"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${GROUP_DOT[g]} ${
                        activeGroup === g && g === "todo" ? "border-white/60" : ""
                      }`}
                    />
                    {GROUP_LABELS[g]} {groupCounts[g]}
                  </button>
                )
              )}
            </div>
          </div>
          <button
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-transform active:scale-[0.96] ${
              selectMode
                ? "bg-etch-deep text-white"
                : "border border-etch-soft text-etch-mid"
            }`}
          >
            {selectMode ? "Done" : "Select"}
          </button>
        </div>
      )}

      {allTags.length > 0 && (
        <div className="-mx-4 mb-3 overflow-x-auto px-4">
          <div className="flex w-max gap-1.5">
            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-transform active:scale-[0.95] ${
                  activeTag === tag
                    ? "bg-etch-bright text-white"
                    : "bg-etch-bright/10 text-etch-deep dark:text-etch-bright"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile: grouped list */}
      <div className="md:hidden">
        {sections.map(({ group, items }) => (
          <section key={group} className="mb-1">
            <h2 className="flex items-baseline gap-1.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
              {GROUP_LABELS[group]}
              <span className="font-semibold text-gray-300">{items.length}</span>
            </h2>
            <ul className="divide-y divide-etch-soft">
              {items.map((p) => {
                const tags = tagsFor(p.id);
                const photo = photoByProperty[p.id];
                const badge = statusBadge(auditsByProperty[p.id]);
                const isSelected = selected.has(p.id);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/properties/${p.id}`}
                      onClick={(e) => {
                        if (selectMode) {
                          e.preventDefault();
                          toggleSelected(p.id);
                        }
                      }}
                      className={`flex min-h-[72px] items-center gap-3 py-2.5 transition-colors active:bg-etch-soft/50 ${
                        isSelected ? "bg-etch-bright/5" : ""
                      }`}
                    >
                      {selectMode && <SelectCircle on={isSelected} />}
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photo}
                          alt=""
                          loading="lazy"
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-etch-bright/15 text-lg font-extrabold text-etch-mid">
                          {p.name.charAt(0)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{p.name}</p>
                        <p className="truncate text-sm text-gray-500">
                          {p.address_line_1}, {p.city}
                        </p>
                        {tags.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {tags.map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-etch-bright/10 px-2 py-0.5 text-[10px] font-semibold text-etch-deep dark:text-etch-bright"
                              >
                                {t}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-etch-soft text-[10px] uppercase tracking-[0.18em] text-gray-400">
              <th className="py-2.5 pr-3 font-bold">Property</th>
              <th className="py-2.5 pr-3 font-bold">Address</th>
              <th className="py-2.5 pr-3 font-bold">Tags</th>
              <th className="whitespace-nowrap py-2.5 font-bold">This Month</th>
            </tr>
          </thead>
          <tbody>
            {sections.map(({ group, items }) => (
              <Fragment key={group}>
                {items.map((p) => {
                  const tags = tagsFor(p.id);
                  const photo = photoByProperty[p.id];
                  const isSelected = selected.has(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={`border-b border-etch-soft transition-colors hover:bg-etch-soft/40 ${
                        isSelected ? "bg-etch-bright/5" : ""
                      }`}
                    >
                      <td className="py-0 pr-3">
                        <Link
                          href={`/properties/${p.id}`}
                          onClick={(e) => {
                            if (selectMode) {
                              e.preventDefault();
                              toggleSelected(p.id);
                            }
                          }}
                          className="flex items-center gap-2.5 py-3 font-semibold"
                        >
                          {selectMode ? (
                            <SelectCircle on={isSelected} />
                          ) : photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={photo}
                              alt=""
                              loading="lazy"
                              className="h-8 w-8 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-etch-bright/15 text-xs font-extrabold text-etch-mid">
                              {p.name.charAt(0)}
                            </span>
                          )}
                          {p.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 text-sm text-gray-500">
                        {p.address_line_1}, {p.city}
                      </td>
                      <td className="py-3 pr-3">
                        {tags.length > 0 && (
                          <span className="flex flex-wrap gap-1">
                            {tags.map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-etch-bright/10 px-2 py-0.5 text-[10px] font-semibold text-etch-deep dark:text-etch-bright"
                              >
                                {t}
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 text-sm font-semibold text-gray-600">
                        {GROUP_LABELS[group]}
                      </td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="py-10 text-center text-sm text-gray-400">
          No properties match
          {activeTag ? ` the "${activeTag}" tag` : " your search"}.
        </p>
      )}

      {/* Bulk-tag action bar — replaces the tab bar while selecting */}
      {selectMode && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-etch-soft bg-surface/95 px-4 pt-3 backdrop-blur safe-bottom">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-bold">
                {selected.size === 0
                  ? "Tap properties to select"
                  : `${selected.size} selected`}
              </p>
              {justApplied ? (
                <p className="text-xs font-semibold text-etch-mid">{justApplied}</p>
              ) : (
                <button
                  onClick={exitSelectMode}
                  className="text-xs font-bold uppercase tracking-wider text-gray-400"
                >
                  Done
                </button>
              )}
            </div>
            {/* Add / Remove mode toggle */}
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-etch-soft p-1">
              {(["add", "remove"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setTagMode(m)}
                  className={`rounded-full py-1.5 text-xs font-bold capitalize transition-colors ${
                    tagMode === m ? "bg-surface text-etch-ink shadow-sm" : "text-gray-500"
                  }`}
                >
                  {m} tags
                </button>
              ))}
            </div>

            {tagMode === "add" ? (
              <>
                {allTags.length > 0 && (
                  <div className="-mx-4 mt-2 overflow-x-auto px-4">
                    <div className="flex w-max items-center gap-1.5 pb-1">
                      {allTags.map((tag) => (
                        <button
                          key={tag}
                          onClick={() => applyTag(tag)}
                          disabled={applying || selected.size === 0}
                          className="rounded-full bg-etch-bright/10 px-3.5 py-2 text-xs font-bold text-etch-deep transition-transform active:scale-[0.95] disabled:opacity-40 dark:text-etch-bright"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    applyTag(newTag);
                  }}
                  className="mb-1 mt-1.5 flex gap-2"
                >
                  <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="New tag…"
                    className="min-w-0 flex-1 rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
                  />
                  <button
                    type="submit"
                    disabled={applying || selected.size === 0 || !newTag.trim()}
                    className="shrink-0 rounded-full bg-etch-bright px-5 py-2.5 text-sm font-bold text-white transition-transform active:scale-[0.96] disabled:opacity-40"
                  >
                    {applying ? "Adding…" : "Add Tag"}
                  </button>
                </form>
              </>
            ) : (
              <div className="-mx-4 mb-1 mt-2 overflow-x-auto px-4">
                {selected.size === 0 ? (
                  <p className="pb-2 text-xs text-gray-400">
                    Select properties to remove their tags.
                  </p>
                ) : removableTags.length === 0 ? (
                  <p className="pb-2 text-xs text-gray-400">
                    The selected properties have no tags to remove.
                  </p>
                ) : (
                  <div className="flex w-max items-center gap-1.5 pb-2">
                    {removableTags.map((tag) => (
                      <button
                        key={tag}
                        onClick={() => removeTag(tag)}
                        disabled={applying}
                        className="rounded-full bg-red-100 px-3.5 py-2 text-xs font-bold text-red-700 transition-transform active:scale-[0.95] disabled:opacity-40"
                      >
                        − {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
