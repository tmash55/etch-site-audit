import type { SupabaseClient } from "@supabase/supabase-js";
import { rotateImage90 } from "./images";
import type { AuditPhoto } from "./types";

/** Rotate an uploaded audit photo 90° clockwise. Uploads to a fresh storage
 *  path (same-path upserts can serve a stale CDN copy — including into the
 *  PDF), updates the DB row, then removes the old object. */
export async function rotateAuditPhoto(
  supabase: SupabaseClient,
  photo: AuditPhoto
): Promise<{ storage_path: string; storage_url: string }> {
  const blob = await rotateImage90(photo.storage_url);
  const path = `${photo.audit_id}/${crypto.randomUUID()}.jpg`;

  const { error: upErr } = await supabase.storage
    .from("audit-photos")
    .upload(path, blob, { contentType: "image/jpeg" });
  if (upErr) throw upErr;

  const {
    data: { publicUrl },
  } = supabase.storage.from("audit-photos").getPublicUrl(path);

  const { error: dbErr } = await supabase
    .from("audit_photos")
    .update({ storage_path: path, storage_url: publicUrl })
    .eq("id", photo.id);
  if (dbErr) throw dbErr;

  await supabase.storage.from("audit-photos").remove([photo.storage_path]);
  return { storage_path: path, storage_url: publicUrl };
}
