/**
 * Minimal Gmail API helper: refreshes a stored per-PM refresh token into an
 * access token, then creates a draft (with the report PDF attached) in that
 * PM's mailbox. Uses the REST API directly — no googleapis dependency.
 *
 * Requires GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (the same OAuth client wired
 * into Supabase's Google provider). The refresh token comes from the Sign in
 * with Google flow (access_type=offline) and is stored in google_accounts.
 */

export class GmailNotConnectedError extends Error {
  constructor() {
    super("Gmail is not connected for this user.");
    this.name = "GmailNotConnectedError";
  }
}

async function getAccessToken(refreshToken: string): Promise<string> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Google OAuth is not configured (missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)."
    );
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    // invalid_grant = the PM revoked access or the token expired; they need to
    // reconnect (sign in with Google again).
    if (json.error === "invalid_grant") throw new GmailNotConnectedError();
    throw new Error(json.error_description || json.error || "Token refresh failed.");
  }
  return json.access_token as string;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// RFC 2047 encoded-word so non-ASCII subjects (property names, etc.) survive.
function encodeHeader(value: string): string {
  // Printable-ASCII only (space through tilde) passes through untouched;
  // anything outside that range is base64 encoded-word.
  const printableAscii = !/[^ -~]/.test(value);
  return printableAscii
    ? value
    : `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;
}

function buildMime(opts: {
  to: string;
  subject: string;
  body: string;
  attachment?: { filename: string; base64: string };
}): string {
  const boundary = "etch_boundary_0000000000";
  const lines = [
    `To: ${opts.to}`,
    `Subject: ${encodeHeader(opts.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 7bit",
    "",
    opts.body,
  ];

  if (opts.attachment) {
    // Wrap base64 at 76 chars per RFC 2045.
    const wrapped = opts.attachment.base64.replace(/(.{76})/g, "$1\r\n");
    lines.push(
      `--${boundary}`,
      `Content-Type: application/pdf; name="${opts.attachment.filename}"`,
      `Content-Disposition: attachment; filename="${opts.attachment.filename}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrapped
    );
  }
  lines.push(`--${boundary}--`, "");
  return lines.join("\r\n");
}

/** Creates a Gmail draft in the PM's mailbox. The "From" is the authenticated
 *  PM automatically. Returns the draft + message ids. */
export async function createGmailDraft(opts: {
  refreshToken: string;
  to: string;
  subject: string;
  body: string;
  attachment?: { filename: string; base64: string };
}): Promise<{ draftId: string; messageId: string | null }> {
  const accessToken = await getAccessToken(opts.refreshToken);
  const raw = base64url(buildMime(opts));

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/drafts",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message: { raw } }),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      json?.error?.message || `Gmail draft creation failed (${res.status}).`
    );
  }
  return { draftId: json.id, messageId: json.message?.id ?? null };
}
