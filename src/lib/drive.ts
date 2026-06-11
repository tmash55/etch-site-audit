/** Mirrors approved report PDFs into Google Drive via a webhook (an Apps
 *  Script web app — see docs/google-drive-sync.md). Configured with
 *  GDRIVE_WEBHOOK_URL + GDRIVE_WEBHOOK_SECRET; silently skipped when unset.
 *  Never throws: Drive syncing must not break the send flow. */
export async function syncReportToDrive(opts: {
  fileName: string;
  pdfUrl: string;
}): Promise<boolean> {
  const url = process.env.GDRIVE_WEBHOOK_URL;
  const secret = process.env.GDRIVE_WEBHOOK_SECRET;
  if (!url) return false;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: secret ?? "",
        fileName: opts.fileName,
        pdfUrl: opts.pdfUrl,
      }),
      // Apps Script answers a redirect first; follow it to the JSON result.
      redirect: "follow",
    });
    if (!res.ok) {
      console.error("Drive sync failed:", res.status, await res.text());
      return false;
    }
    const body = await res.json().catch(() => ({}));
    return body?.ok === true;
  } catch (e) {
    console.error("Drive sync failed:", e);
    return false;
  }
}
