import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  regenerateReportSection,
  AIBusyError,
  type RegenerableSection,
} from "@/lib/ai/copy";
import { formatAuditMonth } from "@/lib/dates";

export const maxDuration = 120;

const SECTIONS: RegenerableSection[] = [
  "executive_summary",
  "looks_good",
  "improvements",
  "enhancements",
  "email_body",
];

export async function POST(
  request: Request,
  { params }: { params: Promise<{ auditId: string }> }
) {
  const { auditId } = await params;
  const { section } = (await request.json().catch(() => ({}))) as {
    section?: string;
  };
  if (!section || !SECTIONS.includes(section as RegenerableSection)) {
    return NextResponse.json({ error: "Unknown section" }, { status: 400 });
  }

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
      { error: "Add at least one photo before regenerating." },
      { status: 400 }
    );
  }
  if (!note?.raw_text?.trim() && !note?.transcript?.trim()) {
    return NextResponse.json(
      { error: "Add notes before regenerating." },
      { status: 400 }
    );
  }

  try {
    const partial = await regenerateReportSection(
      {
        property: audit.properties,
        note,
        photos,
        findings: findings ?? [],
        pmName: pm?.name ?? "Your Project Manager",
        auditMonthLabel: formatAuditMonth(audit.audit_month),
        auditTitle:
          audit.audit_type === "custom" ? audit.title ?? undefined : undefined,
        template: audit.template ?? undefined,
      },
      section as RegenerableSection
    );
    return NextResponse.json({ section: partial });
  } catch (e) {
    console.error("Section regeneration failed", e);
    if (e instanceof AIBusyError) {
      return NextResponse.json(
        {
          error:
            "Our AI is busy right now. Please try regenerating that section again in a moment.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Couldn't regenerate that section. Please try again." },
      { status: 502 }
    );
  }
}
