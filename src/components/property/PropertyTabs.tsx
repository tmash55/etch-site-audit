"use client";

export type PropertyTab =
  | "overview"
  | "notes"
  | "schedule"
  | "photos"
  | "reports"
  | "activity";

const TABS: { key: PropertyTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "notes", label: "Notes" },
  { key: "schedule", label: "Schedule" },
  { key: "photos", label: "Photos" },
  { key: "reports", label: "Reports" },
  { key: "activity", label: "Activity" },
];

export default function PropertyTabs({
  tab,
  onTab,
}: {
  tab: PropertyTab;
  onTab: (t: PropertyTab) => void;
}) {
  return (
    <div className="no-scrollbar -mx-4 mt-6 touch-pan-x overflow-x-auto overflow-y-hidden border-b border-etch-soft px-4">
      <div className="flex w-max gap-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => onTab(t.key)}
            className={`relative whitespace-nowrap px-3.5 py-2.5 text-sm font-bold transition-colors ${
              tab === t.key ? "text-etch-mid" : "text-gray-400 hover:text-gray-600"
            }`}
          >
            {t.label}
            {tab === t.key && (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-etch-bright" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
