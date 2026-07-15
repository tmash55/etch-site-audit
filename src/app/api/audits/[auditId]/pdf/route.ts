import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildReportHtml } from "@/lib/report/html";
import { renderPdf } from "@/lib/report/pdf";
import { reportFileName } from "@/lib/report/filename";
import { formatAuditMonth, formatDate } from "@/lib/dates";

export const maxDuration = 120;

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

  const [{ data: report }, { data: photos }, { data: pm }] = await Promise.all([
    supabase
      .from("reports")
      .select("*")
      .eq("audit_id", auditId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("audit_photos")
      .select("*")
      .eq("audit_id", auditId)
      .order("sort_order"),
    supabase
      .from("users")
      .select("name, phone")
      .eq("id", audit.pm_user_id)
      .single(),
  ]);

  if (!report?.generated_copy_json) {
    return NextResponse.json(
      { error: "Generate the report copy first." },
      { status: 400 }
    );
  }

  const html = buildReportHtml(audit.template ?? "standard", {
    property: audit.properties,
    copy: report.generated_copy_json,
    photos: photos ?? [],
    pmName: pm?.name ?? "Project Manager",
    pmPhone: pm?.phone ?? null,
    auditMonthLabel: formatAuditMonth(audit.audit_month),
    // A PM may correct the field-visit date; otherwise use the timestamp from
    // when the audit began. Pinning it to Central Time avoids UTC date drift.
    auditDateLabel: formatDate(
      audit.report_date ?? audit.started_at,
      "America/Chicago"
    ),
    jobMapUrl: audit.job_map_url ?? null,
    jobDetails: audit.job_details ?? null,
  });

  let pdf: Buffer;
  try {
    pdf = await renderPdf(html);
  } catch (e) {
    console.error("PDF rendering failed", e);
    return NextResponse.json(
      { error: "PDF rendering failed. Please try again." },
      { status: 502 }
    );
  }

  const path = `${auditId}/${reportFileName({
    auditId,
    propertyName: audit.properties.name,
    auditMonthLabel: formatAuditMonth(audit.audit_month),
    version: report.version,
  })}`;
  const { error: uploadError } = await supabase.storage
    .from("report-pdfs")
    .upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from("report-pdfs").getPublicUrl(path);

  await supabase
    .from("reports")
    .update({ pdf_path: path, pdf_url: publicUrl })
    .eq("id", report.id);

  return NextResponse.json({ pdfUrl: publicUrl });
}
