"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetAudit } from "@/app/(app)/properties/[id]/actions";
import { RefreshIcon } from "@/components/icons";

/** Wipes an audit back to an empty draft after a confirmation. Use `redirectTo`
 *  to leave the current screen (e.g. from Review), or `reload` to hard-refresh
 *  a screen whose client state would otherwise go stale (e.g. Walk Mode). */
export default function ResetAuditButton({
  auditId,
  redirectTo,
  reload = false,
  label = "Reset audit",
  className,
}: {
  auditId: string;
  redirectTo?: string;
  reload?: boolean;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function doReset() {
    setBusy(true);
    setError(null);
    try {
      await resetAudit(auditId);
      if (redirectTo) {
        router.push(redirectTo);
      } else if (reload) {
        window.location.reload();
        return;
      } else {
        router.refresh();
      }
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reset failed.");
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className={
          className ??
          "flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-400 transition-colors hover:text-red-500"
        }
      >
        <RefreshIcon className="h-3.5 w-3.5" /> {label}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            aria-label="Cancel"
            onClick={() => !busy && setOpen(false)}
            className="absolute inset-0 bg-black/50"
          />
          <div className="relative w-full max-w-sm rounded-2xl bg-surface p-5 shadow-xl">
            <h2 className="text-base font-bold">Reset this audit?</h2>
            <p className="mt-1 text-sm text-gray-500">
              This permanently deletes its photos, notes, findings, and any
              report drafts, and starts the walk over. This can&apos;t be undone.
            </p>
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setOpen(false)}
                disabled={busy}
                className="flex-1 rounded-full border border-etch-soft py-3 text-sm font-bold text-gray-500 transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={doReset}
                disabled={busy}
                className="flex-1 rounded-full bg-red-600 py-3 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
              >
                {busy ? "Resetting…" : "Reset audit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
