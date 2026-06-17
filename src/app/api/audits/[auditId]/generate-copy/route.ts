import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateReportCopy, AIBusyError } from "@/lib/ai/copy";
import { formatAuditMonth } from "@/lib/dates";
import { auditLabel, type ReportCopy } from "@/lib/types";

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

  const [{ data: photos }, { data: note }, { data: pm }, { data: findings }] =
    await Promise.all([
      supabase
        .from("audit_photos")
        .select("*")
        .eq("audit_id", auditId)
        .order("sort_order"),
      supabase
        .from("audit_notes")
        .select("*")
        .eq("audit_id", auditId)
        .maybeSingle(),
      supabase.from("users").select("name").eq("id", user.id).single(),
      supabase
        .from("audit_findings")
        .select("*")
        .eq("audit_id", auditId)
        .order("sort_order")
        .order("created_at"),
    ]);

  if (!photos?.length) {
    return NextResponse.json(
      { error: "Add at least one photo before generating a report." },
      { status: 400 }
    );
  }
  if (!note?.raw_text?.trim() && !note?.transcript?.trim()) {
    return NextResponse.json(
      { error: "Add notes before generating a report." },
      { status: 400 }
    );
  }

  let generated;
  try {
    generated = await generateReportCopy({
      property: audit.properties,
      note,
      photos,
      findings: findings ?? [],
      pmName: pm?.name ?? "Your Project Manager",
      auditMonthLabel: formatAuditMonth(audit.audit_month),
      auditTitle: audit.audit_type === "custom" ? audit.title ?? undefined : undefined,
      template: audit.template ?? undefined,
    });
  } catch (e) {
    console.error("Copy generation failed", e);
    if (e instanceof AIBusyError) {
      return NextResponse.json(
        {
          error:
            "Our AI is busy right now. Your notes and photos are saved — please tap Generate again in a moment.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "AI report generation failed. Please try again." },
      { status: 502 }
    );
  }

  const copy: ReportCopy = {
    executive_summary: generated.executive_summary,
    overall_condition: generated.overall_condition,
    looks_good: generated.looks_good,
    improvements: generated.improvements,
    enhancements: generated.enhancements,
    highlight_bullets: generated.highlight_bullets,
    observation_bullets: generated.observation_bullets,
    recommended_next_step: generated.recommended_next_step,
    additional_opportunities: generated.additional_opportunities,
    photo_captions: Object.fromEntries(
      generated.photo_captions.map((c) => [c.photo_id, c.caption])
    ),
    email_body: generated.email_body,
  };

  // Persist AI captions on the photos that got one.
  await Promise.all(
    generated.photo_captions
      .filter((c) => photos.some((p) => p.id === c.photo_id))
      .map((c) =>
        supabase
          .from("audit_photos")
          .update({ ai_caption: c.caption })
          .eq("id", c.photo_id)
      )
  );

  // New report version per generation.
  const { data: lastReport } = await supabase
    .from("reports")
    .select("version")
    .eq("audit_id", auditId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: report, error: reportError } = await supabase
    .from("reports")
    .insert({
      audit_id: auditId,
      version: (lastReport?.version ?? 0) + 1,
      title: `${audit.properties.name} — ${auditLabel(audit, formatAuditMonth(audit.audit_month))}`,
      generated_copy_json: copy,
    })
    .select("*")
    .single();
  if (reportError) {
    return NextResponse.json({ error: reportError.message }, { status: 500 });
  }

  // Track enhancement recommendations for future CRM push.
  if (generated.enhancements?.recommendations?.length) {
    await supabase.from("recommendations").insert(
      generated.enhancements.recommendations.map((r) => ({
        audit_id: auditId,
        property_id: audit.property_id,
        category: "enhancement",
        description: `${r.title}: ${r.description}`,
      }))
    );
  }

  // Opportunity findings become CRM recommendations directly. Clear the prior
  // batch first so regenerating doesn't pile up duplicates.
  const opportunityFindings = (findings ?? []).filter(
    (f: { kind: string }) => f.kind === "opportunity"
  );
  await supabase
    .from("recommendations")
    .delete()
    .eq("audit_id", auditId)
    .eq("category", "finding");
  if (opportunityFindings.length) {
    await supabase.from("recommendations").insert(
      opportunityFindings.map((f: { title: string; detail: string | null }) => ({
        audit_id: auditId,
        property_id: audit.property_id,
        category: "finding",
        description: f.detail ? `${f.title}: ${f.detail}` : f.title,
      }))
    );
  }

  await supabase
    .from("audits")
    .update({ status: "generated", submitted_at: new Date().toISOString() })
    .eq("id", auditId);

  return NextResponse.json({ reportId: report.id });
}
