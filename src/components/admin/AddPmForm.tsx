"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createPm, type AdminActionState } from "@/app/admin/actions";

export default function AddPmForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<AdminActionState, FormData>(
    createPm,
    {}
  );

  useEffect(() => {
    if (!state.ok) return;
    // Defer the setState so it isn't called synchronously in the effect body.
    queueMicrotask(() => setOpen(false));
    router.refresh();
  }, [state.ok, router]);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded-full border border-etch-soft px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-etch-mid transition-transform active:scale-[0.96]"
      >
        + Add PM
      </button>
    );
  }

  return (
    <form
      action={action}
      className="flex flex-wrap items-center gap-2 rounded-xl border border-etch-soft p-2"
    >
      <input
        name="name"
        required
        placeholder="Name"
        className="w-28 rounded-[5px] border border-etch-soft bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-etch-bright"
      />
      <input
        name="email"
        type="email"
        required
        placeholder="Email"
        className="w-44 rounded-[5px] border border-etch-soft bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-etch-bright"
      />
      <input
        name="password"
        type="text"
        required
        minLength={8}
        placeholder="Temp password (8+)"
        className="w-40 rounded-[5px] border border-etch-soft bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-etch-bright"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-etch-bright px-4 py-1.5 text-sm font-bold text-white transition-transform active:scale-[0.96] disabled:opacity-50"
      >
        {pending ? "Adding…" : "Create"}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-xs font-bold uppercase tracking-wider text-gray-400"
      >
        Cancel
      </button>
      {state.error && (
        <p className="w-full text-xs text-red-600">{state.error}</p>
      )}
    </form>
  );
}
