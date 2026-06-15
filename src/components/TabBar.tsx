"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOutButton from "./SignOutButton";
import { ThemeToggleSegmented } from "./ThemeToggle";
import {
  EllipsisIcon,
  FileIcon,
  HomeIcon,
  PlusIcon,
  PulseIcon,
  XIcon,
} from "./icons";

// Tabs live on top-level destinations only; flow screens (capture, review,
// property pages) keep their own pinned action bars and full focus.
const VISIBLE_ON = new Set(["/", "/reports", "/activity"]);

const MORE_LINKS = [
  { href: "/properties/new", label: "Add Property" },
  { href: "/import", label: "Import from CSV" },
];
const ADMIN_LINK = { href: "/admin", label: "Team Dashboard" };

function Tab({
  href,
  label,
  active,
  icon: Icon,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: typeof HomeIcon;
}) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center gap-1 pb-1 pt-2.5 text-[10px] font-bold ${
        active ? "text-etch-mid" : "text-gray-400"
      }`}
    >
      <Icon className="h-[22px] w-[22px]" />
      {label}
    </Link>
  );
}

export default function TabBar({ isAdmin = false }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreLinks = isAdmin ? [ADMIN_LINK, ...MORE_LINKS] : MORE_LINKS;

  if (!VISIBLE_ON.has(pathname)) return null;

  return (
    <>
      {/* Reserve space so page content clears the fixed bar */}
      <div className="h-20 sm:hidden" aria-hidden />

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-etch-soft bg-surface/95 backdrop-blur safe-bottom sm:hidden">
        <div className="grid grid-cols-5">
          <Tab href="/" label="Home" icon={HomeIcon} active={pathname === "/"} />
          <Tab
            href="/reports"
            label="Reports"
            icon={FileIcon}
            active={pathname === "/reports"}
          />
          {/* Raised primary action — the komoot "Record" treatment */}
          <Link
            href="/audits/new"
            className="flex flex-col items-center gap-1 pb-1 text-[10px] font-bold text-etch-mid"
          >
            <span className="-mt-5 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-etch-bright text-white shadow-lg shadow-etch-bright/30 ring-4 ring-page transition-transform active:scale-[0.94]">
              <PlusIcon className="h-6 w-6" />
            </span>
            New Audit
          </Link>
          <Tab
            href="/activity"
            label="Activity"
            icon={PulseIcon}
            active={pathname === "/activity"}
          />
          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-1 pb-1 pt-2.5 text-[10px] font-bold text-gray-400"
          >
            <EllipsisIcon className="h-[22px] w-[22px]" />
            More
          </button>
        </div>
      </nav>

      {/* Portaled: the header/tab-bar backdrop-blur would otherwise trap this
          fixed overlay inside its containing block. */}
      {moreOpen &&
        createPortal(
          <div className="fixed inset-0 z-40">
            <button
              aria-label="Close menu"
              onClick={() => setMoreOpen(false)}
              className="nav-backdrop absolute inset-0 bg-black/30"
            />
            <div className="nav-sheet absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface shadow-[0_-8px_30px_rgba(0,0,0,0.15)] safe-bottom">
              <div className="flex items-center justify-between px-6 pt-5">
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-etch-ink">
                  More
                </span>
                <button
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 transition-transform active:scale-[0.92]"
                >
                  <XIcon className="h-5 w-5" />
                </button>
              </div>
              <nav className="px-6 pb-2">
                {moreLinks.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setMoreOpen(false)}
                    className="block border-b border-etch-soft py-3.5 text-base font-semibold text-etch-ink active:text-etch-mid"
                  >
                    {l.label}
                  </Link>
                ))}
              </nav>
              <div className="space-y-4 px-6 py-4">
                <ThemeToggleSegmented />
                <SignOutButton />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
