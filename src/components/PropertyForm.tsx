"use client";

import { useActionState } from "react";
import type { Property } from "@/lib/types";
import type { PropertyFormState } from "@/app/(app)/properties/actions";

const inputBare =
  "rounded-[5px] border border-etch-soft bg-surface px-4 py-3 text-base outline-none focus:border-etch-bright";
const inputClass = `w-full ${inputBare}`;
const labelClass =
  "mb-1.5 block text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400";

export default function PropertyForm({
  action,
  submitLabel,
  property,
}: {
  action: (
    prev: PropertyFormState,
    formData: FormData
  ) => Promise<PropertyFormState>;
  submitLabel: string;
  property?: Property;
}) {
  const [state, formAction, pending] = useActionState<PropertyFormState, FormData>(
    action,
    {}
  );

  return (
    <form action={formAction} className="mt-5 space-y-4">
      {property && <input type="hidden" name="id" value={property.id} />}

      <div>
        <label className={labelClass}>Property</label>
        <input
          name="name"
          required
          placeholder="Property name"
          defaultValue={property?.name ?? ""}
          className={inputClass}
        />
      </div>

      <div className="space-y-2.5">
        <label className={labelClass}>Address</label>
        <input
          name="address_line_1"
          required
          autoComplete="address-line1"
          placeholder="Street address"
          defaultValue={property?.address_line_1 ?? ""}
          className={inputClass}
        />
        <input
          name="address_line_2"
          autoComplete="address-line2"
          placeholder="Suite, building… (optional)"
          defaultValue={property?.address_line_2 ?? ""}
          className={inputClass}
        />
        <div className="flex gap-2.5">
          <input
            name="city"
            required
            autoComplete="address-level2"
            placeholder="City"
            defaultValue={property?.city ?? ""}
            className={`${inputBare} min-w-0 flex-1`}
          />
          <input
            name="state"
            required
            maxLength={2}
            placeholder="ST"
            defaultValue={property?.state ?? "IA"}
            className={`${inputBare} w-16 px-0 text-center uppercase`}
          />
          <input
            name="postal_code"
            required
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="Zip"
            defaultValue={property?.postal_code ?? ""}
            className={`${inputBare} w-24`}
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <label className={labelClass}>Primary Contact</label>
        <input
          name="owner_contact_name"
          required
          placeholder="Contact name"
          defaultValue={property?.owner_contact_name ?? ""}
          className={inputClass}
        />
        <input
          name="owner_contact_email"
          required
          type="email"
          inputMode="email"
          placeholder="Contact email (reports send here)"
          defaultValue={property?.owner_contact_email ?? ""}
          className={inputClass}
        />
        <input
          name="owner_contact_phone"
          type="tel"
          inputMode="tel"
          placeholder="Contact phone (optional)"
          defaultValue={property?.owner_contact_phone ?? ""}
          className={inputClass}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-etch-bright py-3.5 text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
