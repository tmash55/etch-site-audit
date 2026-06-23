export type UserRole = "admin" | "project_manager" | "manager";
export type AuditStatus =
  | "draft"
  | "generated"
  | "pending_approval"
  | "approved"
  | "sent"
  | "archived";
export type PhotoCategory = "looks_good" | "needs_improvement" | "upsell" | "other";
export type ReportTemplate = "standard" | "quarterly" | "job_packet";
export type AuditType = "monthly" | "custom";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
}

export interface Property {
  id: string;
  external_source: "hubspot" | "aspire" | "manual";
  external_id: string | null;
  name: string;
  address_line_1: string;
  address_line_2: string | null;
  city: string;
  state: string;
  postal_code: string;
  assigned_pm_user_id: string | null;
  owner_contact_name: string;
  owner_contact_email: string;
  owner_contact_phone: string | null;
  notes: string | null;
  owner_interests?: string | null;
  opportunity_notes?: string | null;
  cover_photo_url?: string | null;
  cover_photo_path?: string | null;
  next_audit_on?: string | null;
  next_audit_note?: string | null;
  audit_recurring?: boolean;
  active: boolean;
  created_at: string;
}

export interface PropertyVisit {
  id: string;
  property_id: string;
  user_id: string;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  talked_to_owner: boolean;
  cancelled: boolean;
}

export interface PropertyReminder {
  id: string;
  property_id: string;
  user_id: string;
  note: string;
  due_on: string | null;
  done_at: string | null;
  created_at: string;
}

export interface Tag {
  id: string;
  name: string;
}

// Job-packet-only fields the PM enters on the edit page (free text so values
// like "18 man hours on site" or "$4,500" read naturally on the PDF).
export interface JobDetails {
  sales_rep_name?: string;
  sales_rep_phone?: string;
  scope_of_work?: string;
  crew_size?: string;
  budgeted_hours?: string;
  tentative_duration?: string;
  estimated_budget?: string;
}

export interface Audit {
  id: string;
  property_id: string;
  pm_user_id: string;
  audit_month: string;
  audit_type: AuditType;
  title: string | null;
  template: ReportTemplate;
  job_map_url: string | null;
  job_details: JobDetails | null;
  status: AuditStatus;
  started_at: string;
  finished_walkthrough_at: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  sent_at: string | null;
  // The date the audit/report was completed. Null falls back to "today" at PDF
  // build time; a PM can override it on the review screen.
  report_date: string | null;
}

/** Display label for an audit: its custom title (set on any audit type), else
 *  the default "<Month> Site Audit". */
export function auditLabel(
  audit: Pick<Audit, "audit_type" | "title" | "audit_month">,
  monthLabel: string
): string {
  if (audit.title?.trim()) return audit.title.trim();
  return `${monthLabel} Site Audit`;
}

export interface AuditPhoto {
  id: string;
  audit_id: string;
  storage_path: string;
  storage_url: string;
  thumbnail_url: string | null;
  category: PhotoCategory;
  caption: string | null;
  ai_caption: string | null;
  sort_order: number;
  latitude: number | null;
  longitude: number | null;
  taken_at: string | null;
}

export interface AuditNote {
  id: string;
  audit_id: string;
  raw_text: string | null;
  audio_path: string | null;
  audio_url: string | null;
  transcript: string | null;
  cleaned_summary: string | null;
  good_observations: string | null;
  improvement_observations: string | null;
  upsell_opportunities: string | null;
}

export type FindingKind = "issue" | "opportunity";

export const FINDING_KIND_LABELS: Record<FindingKind, string> = {
  issue: "Issue",
  opportunity: "Opportunity",
};

export interface AuditFinding {
  id: string;
  audit_id: string;
  kind: FindingKind;
  title: string;
  detail: string | null;
  sort_order: number;
  created_at: string;
  photo_ids?: string[];
}

export interface Report {
  id: string;
  audit_id: string;
  version: number;
  title: string;
  pdf_path: string | null;
  pdf_url: string | null;
  generated_copy_json: ReportCopy | null;
  approved_by_user_id: string | null;
  approved_at: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface Recommendation {
  id: string;
  audit_id: string;
  property_id: string;
  category: string;
  description: string;
  priority: "low" | "medium" | "high";
  status: "suggested" | "reviewed" | "pushed_to_crm" | "dismissed";
}

/** Shape of the AI-generated report copy stored in reports.generated_copy_json */
export interface ReportCopy {
  executive_summary: string;
  overall_condition: "Excellent" | "Good" | "Fair" | "Needs Attention";
  looks_good: { heading: string; body: string };
  improvements: { heading: string; body: string; action_items: string[] };
  enhancements: {
    heading: string;
    body: string;
    recommendations: { title: string; description: string; benefit: string }[];
  } | null;
  // Bullet-form copy used by the quarterly template (optional on older reports).
  highlight_bullets?: string[];
  observation_bullets?: string[];
  recommended_next_step?: string;
  additional_opportunities?: string[];
  photo_captions: Record<string, string>; // photo id -> caption
  email_body: string;
}

export const REPORT_TEMPLATES: {
  value: ReportTemplate;
  label: string;
  description: string;
  reportType: string;
}[] = [
  {
    value: "standard",
    label: "Standard",
    description: "4 pages — summary, highlights, observations, enhancements",
    reportType: "Monthly Site Audit",
  },
  {
    value: "quarterly",
    label: "Quarterly",
    description: "5 pages — adds a full site summary & recommendations page",
    reportType: "Quarterly Site Audit",
  },
  {
    value: "job_packet",
    label: "Job Packet",
    description:
      "Internal crew packet — scope of work, blank services table, site map & photos with sign-off",
    reportType: "Job Packet",
  },
];

export const PHOTO_CATEGORY_LABELS: Record<PhotoCategory, string> = {
  looks_good: "Looks Good",
  needs_improvement: "Needs Improvement",
  upsell: "Enhancement",
  other: "Other",
};

export type DocumentType =
  | "contract"
  | "proposal"
  | "invoice"
  | "site_map"
  | "permit"
  | "photo"
  | "other";

export const DOCUMENT_TYPES: DocumentType[] = [
  "contract",
  "proposal",
  "invoice",
  "site_map",
  "permit",
  "photo",
  "other",
];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  contract: "Contract",
  proposal: "Proposal",
  invoice: "Invoice",
  site_map: "Site Map",
  permit: "Permit",
  photo: "Photo",
  other: "Other",
};

/** A file a PM uploads against a property — contracts, proposals, permits, etc. */
export interface PropertyDocument {
  id: string;
  property_id: string;
  uploaded_by: string | null;
  title: string;
  doc_type: DocumentType;
  file_name: string | null;
  storage_path: string;
  storage_url: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
}

export const AUDIT_STATUS_LABELS: Record<AuditStatus, string> = {
  draft: "In Progress",
  generated: "Report Drafted",
  pending_approval: "Pending Approval",
  approved: "Approved",
  sent: "Sent",
  archived: "Archived",
};
