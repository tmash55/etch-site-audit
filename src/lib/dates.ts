/** First day of the current month as YYYY-MM-DD (matches audits.audit_month). */
export function currentAuditMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

/** "2026-06-01" -> "June 2026" */
export function formatAuditMonth(auditMonth: string): string {
  const [y, m] = auditMonth.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
