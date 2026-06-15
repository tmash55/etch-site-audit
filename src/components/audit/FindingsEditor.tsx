"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  FINDING_KIND_LABELS,
  type AuditFinding,
  type AuditPhoto,
  type FindingKind,
} from "@/lib/types";
import { PlusIcon, XIcon } from "@/components/icons";

const KIND_BADGE: Record<FindingKind, string> = {
  issue: "bg-amber-100 text-amber-800",
  opportunity: "bg-etch-bright/15 text-etch-deep dark:text-etch-bright",
};

type Draft = {
  id: string | null;
  kind: FindingKind;
  title: string;
  detail: string;
  photoIds: string[];
};

const EMPTY: Draft = { id: null, kind: "issue", title: "", detail: "", photoIds: [] };

export default function FindingsEditor({
  auditId,
  photos,
  initialFindings,
}: {
  auditId: string;
  photos: AuditPhoto[];
  initialFindings: AuditFinding[];
}) {
  const supabase = createClient();
  const [findings, setFindings] = useState<AuditFinding[]>(initialFindings);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function photoUrl(id: string) {
    const p = photos.find((x) => x.id === id);
    return p?.thumbnail_url ?? p?.storage_url ?? "";
  }

  function startAdd() {
    setError(null);
    setDraft({ ...EMPTY });
  }

  function startEdit(f: AuditFinding) {
    setError(null);
    setDraft({
      id: f.id,
      kind: f.kind,
      title: f.title,
      detail: f.detail ?? "",
      photoIds: f.photo_ids ?? [],
    });
  }

  function togglePhoto(id: string) {
    setDraft((d) =>
      d
        ? {
            ...d,
            photoIds: d.photoIds.includes(id)
              ? d.photoIds.filter((x) => x !== id)
              : [...d.photoIds, id],
          }
        : d
    );
  }

  async function syncPhotos(findingId: string, photoIds: string[]) {
    await supabase
      .from("audit_finding_photos")
      .delete()
      .eq("finding_id", findingId);
    if (photoIds.length) {
      await supabase
        .from("audit_finding_photos")
        .insert(photoIds.map((photo_id) => ({ finding_id: findingId, photo_id })));
    }
  }

  async function save() {
    if (!draft) return;
    if (!draft.title.trim()) {
      setError("Give the finding a short title.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (draft.id) {
        const { error: e } = await supabase
          .from("audit_findings")
          .update({
            kind: draft.kind,
            title: draft.title.trim(),
            detail: draft.detail.trim() || null,
          })
          .eq("id", draft.id);
        if (e) throw e;
        await syncPhotos(draft.id, draft.photoIds);
        setFindings((prev) =>
          prev.map((f) =>
            f.id === draft.id
              ? {
                  ...f,
                  kind: draft.kind,
                  title: draft.title.trim(),
                  detail: draft.detail.trim() || null,
                  photo_ids: draft.photoIds,
                }
              : f
          )
        );
      } else {
        const { data: row, error: e } = await supabase
          .from("audit_findings")
          .insert({
            audit_id: auditId,
            kind: draft.kind,
            title: draft.title.trim(),
            detail: draft.detail.trim() || null,
            sort_order: findings.length,
          })
          .select("*")
          .single();
        if (e) throw e;
        await syncPhotos(row.id, draft.photoIds);
        setFindings((prev) => [
          ...prev,
          { ...(row as AuditFinding), photo_ids: draft.photoIds },
        ]);
      }
      setDraft(null);
    } catch {
      setError("Could not save the finding. Check your connection and retry.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    setFindings((prev) => prev.filter((f) => f.id !== id));
    await supabase.from("audit_findings").delete().eq("id", id);
  }

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.25em] text-gray-400">
          Findings ({findings.length})
        </h2>
        {!draft && (
          <button
            onClick={startAdd}
            className="flex items-center gap-1 text-sm font-semibold text-etch-mid"
          >
            <PlusIcon className="h-4 w-4" /> Add
          </button>
        )}
      </div>

      {findings.length > 0 && (
        <ul className="mt-3 space-y-2">
          {findings.map((f) => (
            <li
              key={f.id}
              className="rounded-xl border border-etch-soft p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${KIND_BADGE[f.kind]}`}
                  >
                    {FINDING_KIND_LABELS[f.kind]}
                  </span>
                  <p className="mt-1 font-semibold">{f.title}</p>
                  {f.detail && (
                    <p className="mt-0.5 text-sm text-gray-500">{f.detail}</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    onClick={() => startEdit(f)}
                    className="text-xs font-semibold text-etch-mid"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => remove(f.id)}
                    className="text-xs font-semibold text-red-500"
                  >
                    Delete
                  </button>
                </div>
              </div>
              {f.photo_ids && f.photo_ids.length > 0 && (
                <div className="mt-2 flex gap-1.5">
                  {f.photo_ids.map((pid) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={pid}
                      src={photoUrl(pid)}
                      alt=""
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {draft && (
        <div className="mt-3 rounded-xl border border-etch-soft p-3">
          <div className="flex gap-1.5">
            {(["issue", "opportunity"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setDraft({ ...draft, kind: k })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  draft.kind === k
                    ? "bg-etch-bright text-white"
                    : "bg-etch-soft text-gray-600"
                }`}
              >
                {FINDING_KIND_LABELS[k]}
              </button>
            ))}
          </div>
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Short title (e.g. Irrigation head broken at NE corner)"
            className="mt-3 w-full rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-base outline-none focus:border-etch-bright"
          />
          <textarea
            value={draft.detail}
            onChange={(e) => setDraft({ ...draft, detail: e.target.value })}
            placeholder="Detail (optional)"
            rows={2}
            className="mt-2 w-full resize-none rounded-[5px] border border-etch-soft bg-surface px-3 py-2.5 text-sm outline-none focus:border-etch-bright"
          />
          {photos.length > 0 && (
            <>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.2em] text-gray-400">
                Link photos
              </p>
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {photos.map((p) => {
                  const on = draft.photoIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => togglePhoto(p.id)}
                      className={`relative aspect-square overflow-hidden rounded-lg border-2 ${
                        on ? "border-etch-bright" : "border-transparent"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.thumbnail_url ?? p.storage_url}
                        alt=""
                        className={`h-full w-full object-cover ${on ? "" : "opacity-70"}`}
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button
              onClick={save}
              disabled={saving}
              className="flex-1 rounded-full bg-etch-deep py-2.5 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save finding"}
            </button>
            <button
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              aria-label="Cancel"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-etch-soft text-gray-500"
            >
              <XIcon />
            </button>
          </div>
        </div>
      )}

      {findings.length === 0 && !draft && (
        <p className="mt-3 text-sm text-gray-400">
          Log issues and opportunities so the report is grounded in specifics.
        </p>
      )}
    </section>
  );
}
