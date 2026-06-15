"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { startAudit } from "@/app/(app)/properties/[id]/actions";
import type { Audit, Property } from "@/lib/types";
import { CheckIcon } from "@/components/icons";

type GeoState =
  | { status: "locating" }
  | { status: "matched"; propertyId: string }
  | { status: "none" };

/** Loose street + city match between a reverse-geocoded position and a
 *  property address — good enough to say "you're probably here". */
const STREET_ABBREV: Record<string, string> = {
  street: "st", avenue: "ave", drive: "dr", parkway: "pkwy",
  boulevard: "blvd", lane: "ln", court: "ct", road: "rd", highway: "hwy",
  circle: "cir", place: "pl", terrace: "ter", trail: "trl",
  southwest: "sw", northwest: "nw", northeast: "ne", southeast: "se",
  north: "n", south: "s", east: "e", west: "w",
};

function roadTokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .split(/\s+/)
    .filter((t) => t && !/^\d+$/.test(t))
    .map((t) => STREET_ABBREV[t] ?? t);
}

function matchProperty(
  properties: Property[],
  road: string | undefined,
  city: string | undefined
): Property | undefined {
  if (!road) return undefined;
  const r = roadTokens(road);
  if (r.length === 0) return undefined;
  const c = city ? city.toLowerCase().trim() : null;
  return properties.find((p) => {
    const addr = new Set(roadTokens(p.address_line_1));
    const roadMatch = r.every((t) => addr.has(t));
    const cityMatch = !c || p.city.toLowerCase().trim() === c;
    return roadMatch && cityMatch;
  });
}

export default function NewAuditPicker({
  properties,
  auditsByProperty,
}: {
  properties: Property[];
  auditsByProperty: Record<string, Audit>;
}) {
  const [geo, setGeo] = useState<GeoState>({ status: "locating" });
  const [query, setQuery] = useState("");
  const [customFor, setCustomFor] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!("geolocation" in navigator)) {
      queueMicrotask(() => {
        if (!cancelled) setGeo({ status: "none" });
      });
      return () => {
        cancelled = true;
      };
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&format=jsonv2`,
            { headers: { Accept: "application/json" } }
          );
          const body = await res.json();
          const road = body?.address?.road;
          const city =
            body?.address?.city ?? body?.address?.town ?? body?.address?.suburb;
          const match = matchProperty(properties, road, city);
          if (!cancelled) {
            setGeo(
              match
                ? { status: "matched", propertyId: match.id }
                : { status: "none" }
            );
          }
        } catch {
          if (!cancelled) setGeo({ status: "none" });
        }
      },
      () => {
        if (!cancelled) setGeo({ status: "none" });
      },
      { timeout: 6000, maximumAge: 120000 }
    );
    return () => {
      cancelled = true;
    };
  }, [properties]);

  const matched =
    geo.status === "matched"
      ? properties.find((p) => p.id === geo.propertyId)
      : undefined;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? properties.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.address_line_1.toLowerCase().includes(q) ||
            p.city.toLowerCase().includes(q)
        )
      : properties;
    // Untouched properties first — that's who you're starting an audit for.
    return [...list].sort((a, b) => {
      const aHas = a.id in auditsByProperty ? 1 : 0;
      const bHas = b.id in auditsByProperty ? 1 : 0;
      return aHas - bHas || a.name.localeCompare(b.name);
    });
  }, [properties, query, auditsByProperty]);

  function rowAction(p: Property) {
    const audit = auditsByProperty[p.id];
    if (!audit) {
      return (
        <form action={startAudit}>
          <input type="hidden" name="propertyId" value={p.id} />
          <input type="hidden" name="auditType" value="monthly" />
          <button
            type="submit"
            className="shrink-0 rounded-full bg-etch-bright px-4 py-2 text-xs font-bold text-white transition-transform active:scale-[0.96]"
          >
            Start
          </button>
        </form>
      );
    }
    const href =
      audit.status === "draft"
        ? `/audits/${audit.id}`
        : `/audits/${audit.id}/review`;
    const label =
      audit.status === "draft"
        ? "Continue"
        : audit.status === "sent"
          ? "View"
          : "Review";
    return (
      <Link
        href={href}
        className="shrink-0 rounded-full border-2 border-etch-bright px-4 py-1.5 text-xs font-bold text-etch-mid transition-transform active:scale-[0.96]"
      >
        {label}
      </Link>
    );
  }

  return (
    <div className="mt-4">
      {geo.status === "locating" && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-etch-soft px-4 py-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-etch-bright" />
          <p className="text-sm text-gray-500">
            Checking if you&apos;re at one of your properties…
          </p>
        </div>
      )}

      {matched && (
        <div className="mb-5 rounded-2xl border-2 border-etch-bright bg-etch-bright/5 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-etch-mid">
            <CheckIcon className="h-3.5 w-3.5" /> You&apos;re here
          </p>
          <p className="mt-1.5 text-lg font-extrabold tracking-tight">
            {matched.name}
          </p>
          <p className="text-sm text-gray-500">
            {matched.address_line_1}, {matched.city}
          </p>
          <div className="mt-3 space-y-2">
            {auditsByProperty[matched.id] ? (
              <Link
                href={
                  auditsByProperty[matched.id].status === "draft"
                    ? `/audits/${auditsByProperty[matched.id].id}`
                    : `/audits/${auditsByProperty[matched.id].id}/review`
                }
                className="block w-full rounded-full bg-etch-bright py-3 text-center text-base font-bold text-white transition-transform active:scale-[0.98]"
              >
                {auditsByProperty[matched.id].status === "draft"
                  ? "Continue This Month's Audit"
                  : "Open This Month's Audit"}
              </Link>
            ) : (
              <form action={startAudit}>
                <input type="hidden" name="propertyId" value={matched.id} />
                <input type="hidden" name="auditType" value="monthly" />
                <button
                  type="submit"
                  className="w-full rounded-full bg-etch-bright py-3 text-base font-bold text-white transition-transform active:scale-[0.98]"
                >
                  Start Monthly Audit
                </button>
              </form>
            )}

            {customFor === matched.id ? (
              <form action={startAudit} className="flex gap-2">
                <input type="hidden" name="propertyId" value={matched.id} />
                <input type="hidden" name="auditType" value="custom" />
                <input
                  name="title"
                  required
                  autoFocus
                  placeholder="Custom audit title…"
                  className="min-w-0 flex-1 rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
                />
                <button type="submit" className="shrink-0 rounded-full bg-etch-deep px-5 py-2.5 text-sm font-bold text-white">
                  Start
                </button>
              </form>
            ) : (
              <button
                onClick={() => setCustomFor(matched.id)}
                className="w-full text-center text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-etch-mid"
              >
                + Custom Audit Instead
              </button>
            )}
          </div>
        </div>
      )}

      <input
        type="search"
        placeholder="Search properties…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mb-2 w-full rounded-[5px] border border-etch-soft bg-etch-soft/60 px-4 py-3 text-base outline-none focus:border-etch-bright focus:bg-surface"
      />

      <ul className="divide-y divide-etch-soft">
        {filtered.map((p) => {
          const audit = auditsByProperty[p.id];
          return (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="truncate text-sm text-gray-500">
                  {p.address_line_1}, {p.city}
                  {audit ? ` · ${audit.status === "sent" ? "sent" : "started"}` : ""}
                </p>
              </div>
              {rowAction(p)}
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="py-10 text-center text-sm text-gray-400">
            No properties match your search.
          </li>
        )}
      </ul>

      <p className="mt-6 text-center text-[10px] text-gray-400">
        Location lookup © OpenStreetMap contributors
      </p>
    </div>
  );
}
