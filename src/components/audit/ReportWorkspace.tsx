"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { formatAuditMonth } from "@/lib/dates";
import {
  auditLabel,
  type Audit,
  type AuditFinding,
  type AuditNote,
  type AuditPhoto,
  type Property,
  type Report,
} from "@/lib/types";
import PrepareReport from "./PrepareReport";
import ReviewEditor from "./ReviewEditor";

/** Combined audit report page: prepare inputs (photos, notes, findings,
 *  template) at the top, Generate in the middle, and — once a report exists —
 *  the editable report plus Approve & Send appear inline below. Replaces the
 *  former two-page prepare → review flow. */
export default function ReportWorkspace({
  audit,
  property,
  photos,
  note,
  findings,
  report,
  monthlyProgress,
}: {
  audit: Audit;
  property: Property;
  photos: AuditPhoto[];
  note: AuditNote | null;
  findings: AuditFinding[];
  report: Report | null;
  monthlyProgress: { sent: number; total: number };
}) {
  const reviewRef = useRef<HTMLDivElement>(null);

  // Scroll to the report when it first appears (revisiting a generated report,
  // or right after generating a new version).
  useEffect(() => {
    if (report?.id) {
      reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [report?.id]);

  return (
    <div>
      <Link
        href={`/audits/${audit.id}`}
        className="text-sm font-semibold text-etch-mid"
      >
        ← Back to Walk Mode
      </Link>
      <h1 className="mt-2 text-xl font-extrabold tracking-tight">
        {report ? "Report" : "Prepare Report"}
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        {auditLabel(audit, formatAuditMonth(audit.audit_month))} · {property.name}
      </p>

      <div className="mt-5">
        <PrepareReport
          embedded
          hasReport={!!report}
          audit={audit}
          property={property}
          photos={photos}
          note={note}
          findings={findings}
        />
      </div>

      {report && (
        <div
          ref={reviewRef}
          className="mt-8 border-t-2 border-dashed border-etch-soft pt-6"
        >
          <ReviewEditor
            embedded
            key={report.id}
            audit={audit}
            property={property}
            report={report}
            initialPhotos={photos}
            monthlyProgress={monthlyProgress}
          />
        </div>
      )}
    </div>
  );
}
