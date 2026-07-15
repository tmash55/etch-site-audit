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

export function formatDate(iso: string, timeZone?: string): string {
  // Date-only strings ("2026-06-16") parse as UTC midnight, which renders a
  // day early in US timezones — pin them to local noon.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(timeZone ? { timeZone } : {}),
  });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Last `n` audit months ending at the current one, oldest first. */
export function lastAuditMonths(n: number): string[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
}

/** "2026-06-01" -> "Jun" */
export function shortMonth(auditMonth: string): string {
  const [y, m] = auditMonth.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" });
}
