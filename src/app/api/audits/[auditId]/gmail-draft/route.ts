import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { formatAuditMonth } from "@/lib/dates";
import { auditLabel } from "@/lib/types";
import { reportFileName } from "@/lib/report/filename";
import { createGmailDraft, GmailNotConnectedError } from "@/lib/gmail";

export const maxDuration = 60;

// Creates a draft of the report email in the signed-in PM's own Gmail, with the
// report PDF attached. The PM reviews and sends it from Gmail. Requires the PM
// to have signed in with Google (so we hold a refresh token).
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ auditId: string }> }
) {
  const { auditId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Refresh token lives in a service-role-only table.
  const admin = createServiceClient();
  const { data: googleAccount } = await admin
    .from("google_accounts")
    .select("refresh_token")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!googleAccount?.refresh_token) {
    return NextResponse.json(
      { error: "Connect your Gmail first.", needsConnect: true },
      { status: 409 }
    );
  }

  const { data: audit } = await supabase
    .from("audits")
    .select("*, properties(*)")
    .eq("id", auditId)
    .single();
  if (!audit) {
    return NextResponse.json({ error: "Audit not found" }, { status: 404 });
  }

  const { data: report } = await supabase
    .from("reports")
    .select("*")
    .eq("audit_id", auditId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!report?.pdf_url) {
    return NextResponse.json(
      { error: "Generate the PDF first (tap Preview), then save the draft.", needsPdf: true },
      { status: 400 }
    );
  }

  const auditTitle = auditLabel(audit, formatAuditMonth(audit.audit_month));
  const subject = `${audit.properties.name} — ${auditTitle}`;
  const body =
    report.generated_copy_json?.email_body ??
    `Hi ${audit.properties.owner_contact_name},\n\nYour ${auditTitle.toLowerCase()} report is attached.\n\nBest,\nEtch Outdoor Living`;
  const fileName = reportFileName({
    auditId,
    propertyName: audit.properties.name,
    auditMonthLabel: formatAuditMonth(audit.audit_month),
    version: report.version,
  });

  let draftId: string;
  let messageId: string | null;
  try {
    const pdfRes = await fetch(report.pdf_url);
    if (!pdfRes.ok) throw new Error(`Could not fetch the PDF (${pdfRes.status}).`);
    const base64 = Buffer.from(await pdfRes.arrayBuffer()).toString("base64");
    ({ draftId, messageId } = await createGmailDraft({
      refreshToken: googleAccount.refresh_token,
      to: audit.properties.owner_contact_email,
      subject,
      body,
      attachment: { filename: fileName, base64 },
    }));
  } catch (e) {
    if (e instanceof GmailNotConnectedError) {
      // Token revoked/expired — mark disconnected so the UI prompts a reconnect.
      await admin.from("google_accounts").delete().eq("user_id", user.id);
      await admin.from("users").update({ gmail_connected: false }).eq("id", user.id);
      return NextResponse.json(
        { error: "Your Gmail connection expired. Reconnect and try again.", needsConnect: true },
        { status: 409 }
      );
    }
    console.error("Gmail draft failed", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not create the Gmail draft." },
      { status: 502 }
    );
  }

  await supabase.from("email_events").insert({
    report_id: report.id,
    audit_id: auditId,
    recipient_email: audit.properties.owner_contact_email,
    subject,
    body_text: body,
    provider_message_id: messageId,
    status: "queued",
    event_payload_json: {
      provider: "gmail_draft",
      draft_id: draftId,
      pdf_url: report.pdf_url,
    },
  });

  return NextResponse.json({
    ok: true,
    draftId,
    // Gmail can't deep-link to a specific draft id reliably; the drafts list is
    // the dependable target.
    gmailUrl: "https://mail.google.com/mail/u/0/#drafts",
  });
}
