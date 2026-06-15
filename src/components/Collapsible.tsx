"use client";

import { useState } from "react";
import { ChevronDownIcon } from "@/components/icons";

/** A titled section that collapses by default — a count badge hints at what's
 *  inside, the chevron expands it. Children are server-rendered and passed in. */
export default function Collapsible({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 py-1 text-left"
        aria-expanded={open}
      >
        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-400">
          {title}
        </span>
        {count > 0 && (
          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-etch-bright px-1.5 text-[11px] font-bold text-white">
            {count}
          </span>
        )}
        <ChevronDownIcon
          className={`ml-auto h-4 w-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}
