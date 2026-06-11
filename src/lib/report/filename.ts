// Client-facing report filenames: SA1042_Willow-Creek-Townhomes_June-2026.pdf

/** Stable 4-digit audit number derived from the audit id, so the same
 *  audit always carries the same SA number across regenerations. */
export function auditNumber(auditId: string): string {
  const n = parseInt(auditId.replace(/-/g, "").slice(0, 8), 16) % 9000;
  return String(1000 + n);
}

export function reportFileName(opts: {
  auditId: string;
  propertyName: string;
  auditMonthLabel: string; // e.g. "June 2026"
  version: number;
}): string {
  const slug = opts.propertyName
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-{2,}/g, "-")
    .slice(0, 60);
  const month = opts.auditMonthLabel.replace(/\s+/g, "-");
  const version = opts.version > 1 ? `_v${opts.version}` : "";
  return `SA${auditNumber(opts.auditId)}_${slug}_${month}${version}.pdf`;
}
