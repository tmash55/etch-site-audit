import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatAuditMonth } from "@/lib/dates";
import { auditLabel } from "@/lib/types";
import { reportFileName } from "@/lib/report/filename";
import { syncReportToDrive } from "@/lib/drive";

// Email delivery is stubbed for the MVP: the full send flow runs (approval,
// status transitions, email_events logging, preview) but nothing is delivered
// until a sending domain is verified with a provider like Resend.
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
      { error: "Generate the PDF before sending." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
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

  // Real delivery via Resend when configured; stub-log otherwise.
  const resendKey = process.env.RESEND_API_KEY;
  let delivered = false;
  let providerMessageId: string | null = null;
  let providerError: string | null = null;

  if (resendKey) {
    try {
      const pdfRes = await fetch(report.pdf_url);
      if (!pdfRes.ok) throw new Error(`Could not fetch the PDF (${pdfRes.status}).`);
      const pdfB64 = Buffer.from(await pdfRes.arrayBuffer()).toString("base64");
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM ??
            "Etch Outdoor Living <onboarding@resend.dev>",
          to: [audit.properties.owner_contact_email],
          subject,
          text: body,
          attachments: [{ filename: fileName, content: pdfB64 }],
        }),
      });
      const emailBody = await emailRes.json().catch(() => ({}));
      if (emailRes.ok) {
        delivered = true;
        providerMessageId = emailBody.id ?? null;
      } else {
        providerError =
          emailBody?.message ?? `Email provider error (${emailRes.status}).`;
      }
    } catch (e) {
      providerError = e instanceof Error ? e.message : "Email sending failed.";
    }
  }

  const { error: eventError } = await supabase.from("email_events").insert({
    report_id: report.id,
    audit_id: auditId,
    recipient_email: audit.properties.owner_contact_email,
    subject,
    body_text: body,
    provider_message_id: providerMessageId,
    status: resendKey ? (delivered ? "sent" : "failed") : "queued",
    event_payload_json: resendKey
      ? { provider: "resend", error: providerError, pdf_url: report.pdf_url }
      : {
          stub: true,
          note: "Email provider not yet configured — logged but not delivered.",
          pdf_url: report.pdf_url,
        },
  });
  if (eventError) {
    return NextResponse.json({ error: eventError.message }, { status: 500 });
  }

  // With a provider configured, a failed delivery should not mark the audit
  // sent — surface the error so the PM can retry.
  if (resendKey && !delivered) {
    return NextResponse.json(
      { error: `Email delivery failed: ${providerError}` },
      { status: 502 }
    );
  }

  const [, , driveSynced] = await Promise.all([
    supabase
      .from("reports")
      .update({ approved_by_user_id: user.id, approved_at: now, sent_at: now })
      .eq("id", report.id),
    supabase
      .from("audits")
      .update({ status: "sent", approved_at: now, sent_at: now })
      .eq("id", auditId),
    // Archive a copy in Google Drive (no-op until the webhook is configured).
    syncReportToDrive({ fileName, pdfUrl: report.pdf_url }),
  ]);

  return NextResponse.json({
    sent: true,
    stubbed: !resendKey,
    delivered,
    driveSynced,
    preview: {
      to: audit.properties.owner_contact_email,
      subject,
      body,
      pdfUrl: report.pdf_url,
    },
  });
}
