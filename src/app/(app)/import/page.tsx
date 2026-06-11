"use client";

import { useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { createClient } from "@/lib/supabase/client";

// Property fields we can populate from an Aspire/HubSpot CSV export.
const TARGET_FIELDS = [
  { key: "name", label: "Property Name", required: true },
  { key: "address_line_1", label: "Address", required: true },
  { key: "address_line_2", label: "Address Line 2", required: false },
  { key: "city", label: "City", required: true },
  { key: "state", label: "State", required: true },
  { key: "postal_code", label: "Postal Code", required: true },
  { key: "owner_contact_name", label: "Owner Name", required: true },
  { key: "owner_contact_email", label: "Owner Email", required: true },
  { key: "owner_contact_phone", label: "Owner Phone", required: false },
  { key: "pm_email", label: "PM Email (assignment)", required: false },
  { key: "external_id", label: "External ID", required: false },
] as const;

// Header aliases seen in typical Aspire/HubSpot exports, for auto-mapping.
const AUTO_MAP: Record<string, string[]> = {
  name: ["property", "property name", "name", "company", "company name", "site"],
  address_line_1: ["address", "address 1", "street", "street address", "address_line_1"],
  address_line_2: ["address 2", "suite", "address_line_2"],
  city: ["city", "town"],
  state: ["state", "province", "region"],
  postal_code: ["zip", "zip code", "postal code", "postal_code", "postalcode"],
  owner_contact_name: ["owner", "contact", "contact name", "owner name", "primary contact"],
  owner_contact_email: ["email", "owner email", "contact email"],
  owner_contact_phone: ["phone", "owner phone", "contact phone"],
  pm_email: ["pm", "pm email", "account manager", "account manager email", "manager email"],
  external_id: ["id", "external id", "record id", "property id", "opportunity id"],
};

type Row = Record<string, string>;

export default function ImportPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);
    Papa.parse<Row>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const hdrs = res.meta.fields ?? [];
        setHeaders(hdrs);
        setRows(res.data);
        // Auto-map columns by common header names.
        const auto: Record<string, string> = {};
        for (const field of TARGET_FIELDS) {
          const aliases = AUTO_MAP[field.key] ?? [];
          const match = hdrs.find((h) =>
            aliases.includes(h.trim().toLowerCase())
          );
          if (match) auto[field.key] = match;
        }
        setMapping(auto);
      },
      error: () => setError("Could not parse that file. Is it a valid CSV?"),
    });
  }

  async function handleImport() {
    setError(null);
    const missing = TARGET_FIELDS.filter(
      (f) => f.required && !mapping[f.key]
    );
    if (missing.length) {
      setError(
        `Map these required columns first: ${missing.map((f) => f.label).join(", ")}`
      );
      return;
    }

    setImporting(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Resolve PM emails to user ids when the column is mapped.
    const { data: users } = await supabase.from("users").select("id, email");
    const usersByEmail = new Map(
      (users ?? []).map((u) => [u.email.toLowerCase(), u.id])
    );

    const get = (row: Row, key: string) =>
      mapping[key] ? (row[mapping[key]] ?? "").trim() : "";

    const records = rows
      .filter((row) => get(row, "name") && get(row, "address_line_1"))
      .map((row) => ({
        external_source: "manual" as const,
        external_id: get(row, "external_id") || null,
        name: get(row, "name"),
        address_line_1: get(row, "address_line_1"),
        address_line_2: get(row, "address_line_2") || null,
        city: get(row, "city"),
        state: get(row, "state"),
        postal_code: get(row, "postal_code"),
        owner_contact_name: get(row, "owner_contact_name"),
        owner_contact_email: get(row, "owner_contact_email"),
        owner_contact_phone: get(row, "owner_contact_phone") || null,
        assigned_pm_user_id:
          usersByEmail.get(get(row, "pm_email").toLowerCase()) ??
          user?.id ??
          null,
        active: true,
      }));

    if (!records.length) {
      setError("No importable rows found (each row needs a name and address).");
      setImporting(false);
      return;
    }

    const { error: insertError } = await supabase
      .from("properties")
      .insert(records);
    if (insertError) {
      setError(`Import failed: ${insertError.message}`);
    } else {
      setResult(
        `Imported ${records.length} propert${records.length === 1 ? "y" : "ies"}. Rows without a matching PM email were assigned to you.`
      );
      setRows([]);
      setHeaders([]);
      setFileName(null);
    }
    setImporting(false);
  }

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-etch-mid">
        ← Properties
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">
        Import Properties
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        Upload a CSV exported from Aspire or HubSpot. Columns are auto-matched
        where possible — adjust the mapping below before importing.
      </p>

      <label className="mt-5 block">
        <span className="sr-only">Choose CSV</span>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-etch-bright file:px-5 file:py-2.5 file:text-sm file:font-semibold file:text-white"
        />
      </label>

      {fileName && (
        <p className="mt-2 text-sm text-gray-500">
          {fileName} — {rows.length} rows
        </p>
      )}

      {headers.length > 0 && (
        <>
          <div className="mt-5 space-y-2.5">
            {TARGET_FIELDS.map((field) => (
              <div key={field.key} className="flex items-center gap-3">
                <span className="w-40 shrink-0 text-sm font-semibold">
                  {field.label}
                  {field.required && <span className="text-red-500"> *</span>}
                </span>
                <select
                  value={mapping[field.key] ?? ""}
                  onChange={(e) =>
                    setMapping((m) => ({ ...m, [field.key]: e.target.value }))
                  }
                  className="w-full rounded-[5px] border border-etch-soft px-3 py-2 text-sm"
                >
                  <option value="">— not mapped —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <button
            onClick={handleImport}
            disabled={importing}
            className="mt-6 w-full rounded-full bg-etch-bright py-3.5 text-base font-bold text-white disabled:opacity-60"
          >
            {importing ? "Importing…" : `Import ${rows.length} Properties`}
          </button>
        </>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {result && (
        <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {result}
        </p>
      )}
    </div>
  );
}
