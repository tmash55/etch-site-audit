"use client";

import { useMemo, useState } from "react";
import {
  ACTIVITY_TYPE_LABELS,
  type ActivityEntry,
  type ActivityType,
} from "@/lib/activity";
import { formatDate, formatTime } from "@/lib/dates";
import {
  CameraIcon,
  CheckIcon,
  EditIcon,
  FileIcon,
  MailIcon,
  MapPinIcon,
} from "@/components/icons";

const TYPE_ORDER: ActivityType[] = [
  "audit",
  "photo",
  "note",
  "report",
  "email",
  "property",
  "followup",
];

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return formatDate(iso);
}

function EntryIcon({ type }: { type: ActivityType }) {
  const cls = "h-3.5 w-3.5";
  switch (type) {
    case "email":
      return <MailIcon className={cls} />;
    case "photo":
      return <CameraIcon className={cls} />;
    case "report":
      return <FileIcon className={cls} />;
    case "audit":
      return <CheckIcon className={cls} />;
    case "followup":
      return <MapPinIcon className={cls} />;
    default:
      return <EditIcon className={cls} />;
  }
}

export default function ActivityFeed({
  entries,
  showPropertyFilter = false,
}: {
  entries: ActivityEntry[];
  showPropertyFilter?: boolean;
}) {
  const [activeType, setActiveType] = useState<ActivityType | null>(null);
  const [activeProperty, setActiveProperty] = useState<string>("");

  const presentTypes = useMemo(
    () => TYPE_ORDER.filter((t) => entries.some((e) => e.type === t)),
    [entries]
  );
  const propertyNames = useMemo(
    () =>
      [...new Set(entries.map((e) => e.propertyName).filter(Boolean))].sort() as string[],
    [entries]
  );

  const filtered = entries.filter(
    (e) =>
      (!activeType || e.type === activeType) &&
      (!activeProperty || e.propertyName === activeProperty)
  );

  const days: { label: string; items: ActivityEntry[] }[] = [];
  for (const entry of filtered) {
    const label = dayLabel(entry.at);
    const last = days[days.length - 1];
    if (last && last.label === label) last.items.push(entry);
    else days.push({ label, items: [entry] });
  }

  return (
    <div>
      {presentTypes.length > 1 && (
        <div className="-mx-4 mb-2 overflow-x-auto px-4">
          <div className="flex w-max gap-1.5">
            <button
              onClick={() => setActiveType(null)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-[0.95] ${
                activeType === null
                  ? "bg-etch-deep text-white"
                  : "bg-etch-soft text-gray-600"
              }`}
            >
              All
            </button>
            {presentTypes.map((t) => (
              <button
                key={t}
                onClick={() => setActiveType(activeType === t ? null : t)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-transform active:scale-[0.95] ${
                  activeType === t
                    ? "bg-etch-deep text-white"
                    : "bg-etch-soft text-gray-600"
                }`}
              >
                {ACTIVITY_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>
      )}

      {showPropertyFilter && propertyNames.length > 1 && (
        <select
          value={activeProperty}
          onChange={(e) => setActiveProperty(e.target.value)}
          className="mb-4 w-full appearance-none rounded-[5px] border border-etch-soft bg-surface px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-etch-bright sm:max-w-xs"
        >
          <option value="">All properties</option>
          {propertyNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      )}

      {filtered.length === 0 ? (
        <p className="border-t border-etch-soft py-12 text-center text-sm text-gray-400">
          Nothing here yet for this filter.
        </p>
      ) : (
        days.map(({ label, items }) => (
          <section key={label} className="mb-2">
            <h2 className="pb-2 pt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
              {label}
            </h2>
            <ol className="relative ml-4 border-l border-etch-soft">
              {items.map((entry) => (
                <li key={entry.key} className="relative pb-5 pl-6">
                  <span
                    className={`absolute -left-[13px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-page ${
                      entry.type === "email"
                        ? "bg-etch-bright text-white"
                        : "bg-etch-soft text-gray-500"
                    }`}
                  >
                    <EntryIcon type={entry.type} />
                  </span>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-semibold">
                      {entry.title}
                      {entry.failed && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                          Delivery failed
                        </span>
                      )}
                    </p>
                    <p className="shrink-0 text-xs font-medium tabular-nums text-gray-400">
                      {formatTime(entry.at)}
                    </p>
                  </div>
                  {entry.detail && (
                    <p className="mt-0.5 truncate text-sm text-gray-500">
                      {entry.detail}
                    </p>
                  )}
                  {entry.recipient && (
                    <p className="mt-0.5 truncate text-sm text-gray-500">
                      to{" "}
                      <span className="font-medium text-etch-ink">
                        {entry.recipient}
                      </span>
                    </p>
                  )}
                  {entry.pdfUrl && (
                    <a
                      href={entry.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-xs font-semibold text-etch-mid"
                    >
                      View document →
                    </a>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}
