import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatAuditMonth } from "@/lib/dates";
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
  const subject = `${audit.properties.name} — ${formatAuditMonth(audit.audit_month)} Site Audit`;
  const body =
    report.generated_copy_json?.email_body ??
    `Hi ${audit.properties.owner_contact_name},\n\nYour ${formatAuditMonth(audit.audit_month)} site audit report is attached.\n\nBest,\nEtch Outdoor Living`;

  const { error: eventError } = await supabase.from("email_events").insert({
    report_id: report.id,
    audit_id: auditId,
    recipient_email: audit.properties.owner_contact_email,
    subject,
    body_text: body,
    status: "queued",
    event_payload_json: {
      stub: true,
      note: "Email provider not yet configured — logged but not delivered.",
      pdf_url: report.pdf_url,
    },
  });
  if (eventError) {
    return NextResponse.json({ error: eventError.message }, { status: 500 });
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
    syncReportToDrive({
      fileName: reportFileName({
        auditId,
        propertyName: audit.properties.name,
        auditMonthLabel: formatAuditMonth(audit.audit_month),
        version: report.version,
      }),
      pdfUrl: report.pdf_url,
    }),
  ]);

  return NextResponse.json({
    sent: true,
    stubbed: true,
    driveSynced,
    preview: {
      to: audit.properties.owner_contact_email,
      subject,
      body,
      pdfUrl: report.pdf_url,
    },
  });
}
