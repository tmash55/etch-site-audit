"use client";

import { useEffect, useSyncExternalStore } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "./icons";

type Mode = "light" | "dark" | "system";
const MODES: Mode[] = ["light", "dark", "system"];
const EVENT = "etch-theme-change";

function getMode(): Mode {
  if (typeof window === "undefined") return "system";
  const t = window.localStorage.getItem("theme");
  return t === "light" || t === "dark" ? t : "system";
}

function applyTheme(mode: Mode) {
  const dark =
    mode === "dark" ||
    (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute("content", dark ? "#101010" : "#ffffff"));
}

function setMode(mode: Mode) {
  if (mode === "system") localStorage.removeItem("theme");
  else localStorage.setItem("theme", mode);
  applyTheme(mode);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function useThemeMode(): Mode {
  return useSyncExternalStore(subscribe, getMode, () => "system" as Mode);
}

/** Re-applies the theme when the OS setting changes while in system mode. */
function useSystemThemeSync() {
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (getMode() === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
}

const ICONS = { light: SunIcon, dark: MoonIcon, system: MonitorIcon };
const LABELS: Record<Mode, string> = {
  light: "Light",
  dark: "Dark",
  system: "Auto",
};

/** Compact header button — cycles Light → Dark → Auto. */
export function ThemeToggleButton() {
  const mode = useThemeMode();
  useSystemThemeSync();
  const Icon = ICONS[mode];
  const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  return (
    <button
      onClick={() => setMode(next)}
      aria-label={`Theme: ${LABELS[mode]} — switch to ${LABELS[next]}`}
      title={`Theme: ${LABELS[mode]}`}
      className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors hover:text-etch-mid"
    >
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );
}

/** Segmented control for the mobile nav sheet. */
export function ThemeToggleSegmented() {
  const mode = useThemeMode();
  useSystemThemeSync();
  return (
    <div className="grid grid-cols-3 gap-1 rounded-full bg-etch-soft p-1">
      {MODES.map((m) => {
        const Icon = ICONS[m];
        return (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-colors ${
              mode === m
                ? "bg-surface text-etch-ink shadow-sm"
                : "text-gray-500"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {LABELS[m]}
          </button>
        );
      })}
    </div>
  );
}
