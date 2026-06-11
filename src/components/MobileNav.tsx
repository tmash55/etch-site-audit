"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import SignOutButton from "./SignOutButton";
import { ThemeToggleSegmented } from "./ThemeToggle";
import { MenuIcon, XIcon } from "./icons";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/reports", label: "Reports" },
  { href: "/activity", label: "Activity" },
  { href: "/properties/new", label: "Add Property" },
  { href: "/import", label: "Import from CSV" },
];

export default function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <div className="sm:hidden">
      <button
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="flex h-10 w-10 items-center justify-center rounded-full text-etch-ink transition-transform active:scale-[0.92]"
      >
        <MenuIcon />
      </button>

      {/* Portaled to <body>: the header's backdrop-blur creates a containing
          block that would otherwise trap and clip this fixed overlay. */}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-40">
          <button
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="nav-backdrop absolute inset-0 bg-black/30"
          />
          <div className="nav-sheet absolute right-0 top-0 flex h-full w-72 flex-col bg-surface shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-etch-soft pl-6 pr-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-etch-ink">
                Site Audit
              </span>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="flex h-10 w-10 items-center justify-center rounded-full text-gray-400 transition-transform active:scale-[0.92]"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-6 py-2">
              <Link
                href="/audits/new"
                onClick={() => setOpen(false)}
                className="mb-2 mt-3 block rounded-full bg-etch-bright py-3 text-center text-base font-bold text-white transition-transform active:scale-[0.97]"
              >
                + New Audit
              </Link>
              {LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block border-b border-etch-soft py-3.5 text-base font-semibold text-etch-ink active:text-etch-mid"
                >
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="space-y-4 border-t border-etch-soft px-6 py-4 safe-bottom">
              <ThemeToggleSegmented />
              <SignOutButton />
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
