# Google Drive sync for approved reports

When a report is approved & sent, the app POSTs `{fileName, pdfUrl, secret}`
to `GDRIVE_WEBHOOK_URL`. A small Google Apps Script in the Drive owner's
account receives it, downloads the PDF, and files it in a Drive folder.
Files end up owned by the Drive account — no OAuth or service account
needed in the app.

## One-time setup (~10 minutes)

1. **Create the folder** in Google Drive (e.g. `Etch Site Audits`). Open it
   and copy the folder ID from the URL: `drive.google.com/drive/folders/<ID>`.

2. **Create the script**: go to [script.google.com](https://script.google.com)
   → New project → paste this, filling in both constants:

   ```js
   const FOLDER_ID = "PASTE_FOLDER_ID";
   const SECRET = "PASTE_A_LONG_RANDOM_STRING";

   function doPost(e) {
     const out = (o) =>
       ContentService.createTextOutput(JSON.stringify(o)).setMimeType(
         ContentService.MimeType.JSON
       );
     try {
       const body = JSON.parse(e.postData.contents);
       if (body.secret !== SECRET) return out({ ok: false, error: "bad secret" });
       const blob = UrlFetchApp.fetch(body.pdfUrl)
         .getBlob()
         .setName(body.fileName);
       // Subfolder per month, e.g. "June 2026", derived from the filename.
       const month = (body.fileName.match(/_([A-Za-z]+-\d{4})/) || [])[1];
       let folder = DriveApp.getFolderById(FOLDER_ID);
       if (month) {
         const name = month.replace("-", " ");
         const sub = folder.getFoldersByName(name);
         folder = sub.hasNext() ? sub.next() : folder.createFolder(name);
       }
       folder.createFile(blob);
       return out({ ok: true });
     } catch (err) {
       return out({ ok: false, error: String(err) });
     }
   }
   ```

3. **Deploy**: Deploy → New deployment → type **Web app** →
   *Execute as:* **Me** · *Who has access:* **Anyone** → Deploy.
   (The shared secret is what gates access.) Copy the web app URL
   (`https://script.google.com/macros/s/…/exec`).

4. **Configure the app**:

   ```sh
   # .env.local
   GDRIVE_WEBHOOK_URL=https://script.google.com/macros/s/…/exec
   GDRIVE_WEBHOOK_SECRET=<same secret as in the script>

   # Vercel
   printf '<url>' | vercel env add GDRIVE_WEBHOOK_URL production
   printf '<secret>' | vercel env add GDRIVE_WEBHOOK_SECRET production
   ```

   Then redeploy. Until these are set, the sync is silently skipped.

## Behavior

- Fires after every successful Approve & Send; the send API response
  includes `driveSynced: true|false`.
- Failures are logged server-side and never block sending.
- Files are named like `SA2398_Brookview-Senior-Living_June-2026.pdf` and
  sorted into month subfolders.

## Later upgrade path

If Etch moves to Google Workspace and wants files in a Shared Drive with
team ownership, swap this for a service account + Drive API upload — the
app-side call site (`src/lib/drive.ts`) stays the same shape.
