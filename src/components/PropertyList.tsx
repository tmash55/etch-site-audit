"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import type { Audit, Property } from "@/lib/types";
import { PhotoIcon } from "@/components/icons";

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
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<StatusGroup | null>(null);

  const allTags = useMemo(
    () => [...new Set(Object.values(tagsByProperty).flat())].sort(),
    [tagsByProperty]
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
      if (activeTag && !(tagsByProperty[p.id] ?? []).includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.address_line_1.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (tagsByProperty[p.id] ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [properties, query, activeTag, activeGroup, auditsByProperty, tagsByProperty]);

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
      <input
        type="search"
        placeholder="Search properties…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-3 w-full rounded-[5px] border border-etch-soft bg-etch-soft/60 px-4 py-3 text-base outline-none focus:border-etch-bright focus:bg-surface"
      />

      {/* Status filter pills (Linear-style) */}
      <div className="-mx-4 mb-2 overflow-x-auto px-4">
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
                const tags = tagsByProperty[p.id] ?? [];
                const photo = photoByProperty[p.id];
                const badge = statusBadge(auditsByProperty[p.id]);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/properties/${p.id}`}
                      className="flex min-h-[72px] items-center gap-3 py-2.5 active:bg-etch-soft/50"
                    >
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
                  const tags = tagsByProperty[p.id] ?? [];
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-etch-soft transition-colors hover:bg-etch-soft/40"
                    >
                      <td className="py-0 pr-3">
                        <Link
                          href={`/properties/${p.id}`}
                          className="flex items-center gap-2.5 py-3 font-semibold"
                        >
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${GROUP_DOT[group]}`}
                            aria-hidden
                          />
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
    </div>
  );
}
