"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  type DocumentType,
  type PropertyDocument,
} from "@/lib/types";
import { ChevronDownIcon, FileIcon, XIcon } from "@/components/icons";

/** Upload an arbitrary document (contract, proposal, permit, …) against a
 *  property. Files land in the public-read property-documents bucket and a row
 *  is written to property_documents so they stay connected to the property. */
export default function DocumentUploadModal({
  propertyId,
  userId,
  onClose,
  onUploaded,
}: {
  propertyId: string;
  userId: string;
  onClose: () => void;
  onUploaded: (doc: PropertyDocument) => void;
}) {
  const supabase = createClient();
  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<DocumentType>("other");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Default the title to the file name (minus extension) so it's one tap to a
  // sensible title, while staying fully editable.
  function pickFile(f: File | null) {
    setFile(f);
    if (f && !title.trim()) {
      setTitle(f.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function handleUpload() {
    setError(null);
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (!title.trim()) {
      setError("Give the document a title.");
      return;
    }
    setBusy(true);
    try {
      const ext = file.name.includes(".") ? file.name.split(".").pop() : null;
      const path = `${propertyId}/${crypto.randomUUID()}${ext ? `.${ext}` : ""}`;
      const { error: upErr } = await supabase.storage
        .from("property-documents")
        .upload(path, file, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });
      if (upErr) throw upErr;
      const {
        data: { publicUrl },
      } = supabase.storage.from("property-documents").getPublicUrl(path);
      const { data: row, error: insErr } = await supabase
        .from("property_documents")
        .insert({
          property_id: propertyId,
          uploaded_by: userId,
          title: title.trim(),
          doc_type: docType,
          file_name: file.name,
          storage_path: path,
          storage_url: publicUrl,
          mime_type: file.type || null,
          size_bytes: file.size,
        })
        .select("*")
        .single();
      if (insErr) throw insErr;
      onUploaded(row as PropertyDocument);
      onClose();
    } catch (e) {
      console.error("Document upload failed", e);
      setError("Couldn't upload the document. Check your connection and retry.");
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div className="relative w-full rounded-t-3xl bg-surface p-5 shadow-xl safe-bottom sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Upload document</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-etch-soft"
          >
            <XIcon />
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Add a file to this property — contracts, proposals, permits, and more.
        </p>

        <label className="mt-4 block text-xs font-semibold text-gray-500">
          Title
        </label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. 2026 Service Agreement"
          className="mt-1 w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-base outline-none focus:border-etch-bright"
        />

        <label className="mt-3 block text-xs font-semibold text-gray-500">
          Document type
        </label>
        <div className="relative mt-1">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as DocumentType)}
            className="w-full appearance-none rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 pr-10 text-base font-semibold outline-none focus:border-etch-bright"
          >
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        </div>

        <input
          ref={fileInput}
          type="file"
          hidden
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <button
          onClick={() => fileInput.current?.click()}
          className="mt-3 flex w-full items-center gap-3 rounded-xl border-2 border-dashed border-etch-soft px-4 py-3 text-left transition-colors active:bg-etch-soft/40"
        >
          <FileIcon className="h-5 w-5 shrink-0 text-gray-400" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {file ? file.name : "Choose a file"}
          </span>
          {file && (
            <span className="shrink-0 text-xs text-gray-400">
              {(file.size / 1024 / 1024).toFixed(1)} MB
            </span>
          )}
        </button>

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          onClick={handleUpload}
          disabled={busy}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-etch-deep py-3.5 text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "Uploading…" : "Upload document"}
        </button>
      </div>
    </div>
  );
}
