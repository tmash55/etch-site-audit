import type {
  AuditPhoto,
  Property,
  ReportCopy,
  ReportTemplate,
} from "@/lib/types";
import { REPORT_TEMPLATES } from "@/lib/types";
import { ETCH_LOGO_DATA_URI } from "./logo";

/**
 * Renders the Etch Site Audit report as a standalone HTML document in one of
 * three layouts (standard / quarterly / minimal), all sharing the same design
 * language from Etch's Canva templates: letterspaced SITE AUDIT masthead,
 * cyan section bars, "WE GROW TOGETHER" footer, script signature.
 */
export interface ReportData {
  property: Property;
  copy: ReportCopy;
  photos: AuditPhoto[];
  pmName: string;
  pmPhone: string | null;
  auditMonthLabel: string;
  reportDateLabel: string;
}

export function buildReportHtml(
  template: ReportTemplate,
  data: ReportData
): string {
  const pages =
    template === "quarterly"
      ? quarterlyPages(data)
      : template === "minimal"
        ? minimalPages(data)
        : standardPages(data);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&family=Allura&display=swap" rel="stylesheet" />
<style>${CSS}</style>
</head>
<body>
${pages
  .map(
    (content, i) => `<div class="page">${content}${footer(i + 1, pages.length)}</div>`
  )
  .join("\n")}
</body>
</html>`;
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function standardPages(d: ReportData): string[] {
  const good = byCategory(d.photos, ["looks_good"]).slice(0, 2);
  const improve = byCategory(d.photos, ["needs_improvement", "upsell"]).slice(0, 2);

  return [
    coverPage(d, "standard"),

    `${sectionBar("Highlights")}
     <p class="body-copy"><strong>${esc(d.copy.looks_good.heading)}</strong><br/>${esc(d.copy.looks_good.body)}</p>
     ${photoGrid(good, d.copy)}`,

    `${sectionBar("Observations")}
     <p class="body-copy"><strong>${esc(d.copy.improvements.heading)}</strong><br/>${esc(d.copy.improvements.body)}</p>
     ${photoGrid(improve, d.copy)}
     ${actionList(d.copy.improvements.action_items)}`,

    `${enhancementsSection(d) ?? masthead()}
     ${signature(d)}`,
  ];
}

function quarterlyPages(d: ReportData): string[] {
  const good = byCategory(d.photos, ["looks_good"]).slice(0, 2);
  const improve = byCategory(d.photos, ["needs_improvement"]).slice(0, 2);
  const upsell = byCategory(d.photos, ["upsell"]).slice(0, 2);
  const c = d.copy;

  const highlightBullets = c.highlight_bullets?.length
    ? c.highlight_bullets
    : [c.looks_good.body];
  const observationBullets = c.observation_bullets?.length
    ? c.observation_bullets
    : [c.improvements.body];
  const nextStep =
    c.recommended_next_step ??
    c.enhancements?.body ??
    c.improvements.body;

  return [
    coverPage(d, "quarterly"),

    // Site summary & recommendations — the QRTLY template's sell page
    `${sectionBar("Site Summary and Recommendations")}
     <div class="qtr-label">Highlights:</div>
     ${bullets(highlightBullets)}
     <div class="qtr-label">Observations:</div>
     ${bullets(observationBullets)}
     <div class="next-step-box">
       <h3>Recommended Next Step:</h3>
       <p>${esc(nextStep)}</p>
     </div>
     ${
       c.additional_opportunities?.length
         ? `<div class="qtr-label">Additional Opportunities Observed:</div>
            ${bullets(c.additional_opportunities)}`
         : ""
     }`,

    `${sectionBar("Highlights")}
     ${photoGrid(good, c)}
     <div class="section-gap"></div>
     ${sectionBar("Observations")}
     ${photoGrid(improve, c, true)}`,

    `${sectionBar("Enhancement Suggestion")}
     ${
       upsell.length
         ? photoGrid(upsell, c, true)
         : `<p class="body-copy">${esc(c.enhancements?.body ?? "No enhancement photos were captured this visit.")}</p>`
     }
     ${
       c.enhancements?.recommendations?.length
         ? c.enhancements.recommendations.map(recCard).join("\n") + NEXT_STEP_CTA
         : ""
     }`,

    `${masthead()}
     ${signature(d)}`,
  ];
}

function minimalPages(d: ReportData): string[] {
  const good = byCategory(d.photos, ["looks_good"]).slice(0, 2);
  const improve = byCategory(d.photos, ["needs_improvement", "upsell"]).slice(0, 2);

  return [
    coverPage(d, "minimal"),

    `${sectionBar("Highlights")}
     ${photoGrid(good, d.copy)}
     <div class="section-gap"></div>
     ${sectionBar("Observations")}
     ${photoGrid(improve, d.copy, true)}`,

    `${masthead()}
     ${signature(d)}`,
  ];
}

/* ------------------------------------------------------------------ */
/* Shared building blocks                                              */
/* ------------------------------------------------------------------ */

function coverPage(d: ReportData, template: ReportTemplate): string {
  // Property cover photo wins; otherwise fall back to a looks-good shot.
  const coverUrl =
    d.property.cover_photo_url ??
    byCategory(d.photos, ["looks_good"])[0]?.storage_url ??
    d.photos[0]?.storage_url ??
    null;
  const reportType =
    REPORT_TEMPLATES.find((t) => t.value === template)?.reportType ??
    "Site Audit";

  return `${masthead()}
  <div class="cover-grid">
    <div class="cover-left">
      <img class="cover-logo" src="${ETCH_LOGO_DATA_URI}" alt="etch" />
      <div class="label">Property</div>
      <div class="property-name">${esc(d.property.name)}</div>
      <div class="address">${esc(d.property.address_line_1)}, ${esc(d.property.city)}, ${esc(d.property.state)} ${esc(d.property.postal_code)}</div>
      <div class="tick"></div>
      <div class="meta-row">
        <div class="label sm">Report Type</div>
        <div class="value">${esc(reportType)} — ${esc(d.auditMonthLabel)}</div>
      </div>
      <div class="meta-row">
        <div class="label sm">Date</div>
        <div class="value">${esc(d.reportDateLabel)}</div>
      </div>
      <div class="meta-row">
        <div class="label sm">Acct. Manager</div>
        <div class="value">${esc(d.pmName)}${d.pmPhone ? `<br/>${esc(d.pmPhone)}` : ""}</div>
      </div>
      <div class="meta-row">
        <div class="label sm">Overall Condition</div>
        <div class="condition-chip">${esc(d.copy.overall_condition)}</div>
      </div>
    </div>
    <div class="cover-right">
      ${coverUrl ? `<img src="${coverUrl}" alt="" />` : ""}
      <div class="summary-block">
        <div class="label sm">Summary</div>
        <p>${esc(d.copy.executive_summary)}</p>
      </div>
    </div>
  </div>`;
}

function enhancementsSection(d: ReportData): string | null {
  const c = d.copy;
  if (!c.enhancements || c.enhancements.recommendations.length === 0) return null;
  return `${sectionBar("Enhancement Recommendations")}
  <p class="body-copy"><strong>${esc(c.enhancements.heading)}</strong><br/>${esc(c.enhancements.body)}</p>
  ${c.enhancements.recommendations.map(recCard).join("\n")}
  ${NEXT_STEP_CTA}`;
}

const NEXT_STEP_CTA = `<div class="next-step">We can prepare an enhancement quote if you would like to move forward — just reply to this email or give us a call.</div>`;

function recCard(r: { title: string; description: string; benefit: string }): string {
  return `<div class="rec-card">
    <h3>${esc(r.title)}</h3>
    <p>${esc(r.description)}</p>
    <p class="benefit">Benefit: ${esc(r.benefit)}</p>
  </div>`;
}

function signature(d: ReportData): string {
  return `<div class="signature">
    <div class="sig-label">Audit Completed By:</div>
    <div class="sig-row">
      <div class="sig-cell"><div class="script">${esc(d.pmName)}</div></div>
      <div class="sig-cell"><div class="date-line">${esc(d.reportDateLabel)}</div></div>
    </div>
    <div class="sig-name">${esc(d.pmName)}</div>
  </div>`;
}

function masthead(): string {
  return `<div class="masthead">
    <div class="brand">Etch Outdoor Living</div>
    <h1>Site Audit</h1>
    <div class="bar"></div>
  </div>`;
}

function sectionBar(title: string): string {
  return `<div class="section-bar">${esc(title)}</div>`;
}

function photoGrid(
  photos: AuditPhoto[],
  copy: ReportCopy,
  withComments = false
): string {
  if (!photos.length) return "";
  return `<div class="photo-grid">
    ${photos
      .map((p) => {
        const cap = esc(copy.photo_captions[p.id] ?? p.ai_caption ?? p.caption ?? "");
        return `<figure class="photo-card">
        <img src="${p.storage_url}" alt="" />
        <figcaption>${cap}</figcaption>
        ${withComments && cap ? `` : ``}
      </figure>`;
      })
      .join("\n")}
  </div>`;
}

function bullets(items: string[]): string {
  return `<ul class="qtr-bullets">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
}

function actionList(items: string[]): string {
  if (!items.length) return "";
  return `<div class="label" style="font-size:13px;">Recommended Actions</div>
  <ul class="action-list">
    ${items.map((a) => `<li>${esc(a)}</li>`).join("\n")}
  </ul>`;
}

function footer(num: number, total: number): string {
  return `<div class="footer"><span>We Grow Together</span><span class="num">${String(num).padStart(2, "0")}</span></div>`;
}

function byCategory(photos: AuditPhoto[], cats: string[]): AuditPhoto[] {
  return photos.filter((p) => cats.includes(p.category));
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ------------------------------------------------------------------ */
/* Stylesheet                                                          */
/* ------------------------------------------------------------------ */

const CSS = `
  :root {
    --cyan: #0fa9da;
    --deep: #0c5f78;
    --ink: #1f1f1f;
    --gray: #9b9b9b;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { font-family: 'Montserrat', sans-serif; color: var(--ink); }
  .page {
    width: 8.5in;
    height: 11in;
    padding: 0.65in 0.7in 0.9in;
    position: relative;
    page-break-after: always;
    background: #fff;
    overflow: hidden;
  }
  .page:last-child { page-break-after: avoid; }

  .masthead .brand {
    font-size: 13px; font-weight: 600; letter-spacing: 0.45em;
    text-transform: uppercase;
  }
  .masthead h1 {
    font-size: 56px; font-weight: 800; letter-spacing: 0.08em;
    text-transform: uppercase; margin-top: 2px;
  }
  .masthead .bar { height: 26px; background: var(--cyan); margin: 18px -0.7in 0; }

  .section-bar {
    background: var(--cyan); color: #fff; margin: 0 -0.7in;
    padding: 10px 0.7in; font-size: 15px; font-weight: 700;
    letter-spacing: 0.35em; text-transform: uppercase;
  }

  .footer {
    position: absolute; bottom: 0.45in; left: 0.7in; right: 0.7in;
    border-top: 1px solid #e3e3e3; padding-top: 8px;
    display: flex; justify-content: space-between; align-items: center;
    font-size: 10px; letter-spacing: 0.25em; text-transform: uppercase;
    color: var(--ink);
  }
  .footer .num { font-size: 14px; font-weight: 700; letter-spacing: 0; }

  .label {
    color: var(--gray); font-size: 17px; font-weight: 700;
    letter-spacing: 0.18em; text-transform: uppercase;
  }
  .label.sm { font-size: 14px; }
  .value { font-size: 14px; font-weight: 700; margin-top: 2px; }

  /* Cover */
  .cover-grid { display: flex; gap: 0.4in; margin-top: 0.45in; }
  .cover-left { width: 46%; }
  .cover-right { width: 54%; }
  .cover-right img {
    width: 100%; height: 5.1in; object-fit: cover; display: block;
  }
  .cover-logo { height: 64px; margin-bottom: 0.35in; }
  .cover-left .property-name { font-size: 26px; font-weight: 700; margin-top: 2px; }
  .cover-left .address { font-weight: 500; color: #555; font-size: 12px; margin-top: 4px; }
  .tick { width: 0.9in; height: 13px; background: var(--cyan); margin: 0.28in 0; }
  .meta-row { margin-bottom: 0.22in; }
  .condition-chip {
    display: inline-block; margin-top: 4px; padding: 5px 14px;
    border: 2px solid var(--cyan); border-radius: 999px;
    color: var(--deep); font-size: 12px; font-weight: 700;
    letter-spacing: 0.08em; text-transform: uppercase;
  }
  .summary-block { margin-top: 0.45in; }
  .summary-block p { font-size: 12.5px; line-height: 1.7; margin-top: 8px; }

  /* Content */
  /* Cap the measure so paragraphs don't run the full page width — cleaner
     line breaks and easier reading. */
  .body-copy { font-size: 12.5px; line-height: 1.75; margin: 0.25in 0 0.3in; max-width: 6in; }
  .photo-grid { display: flex; gap: 0.3in; margin: 0.3in 0 0.35in; align-items: flex-start; }
  .photo-card { flex: 1; min-width: 0; }
  /* Natural orientation: photos render at their own aspect ratio inside
     width/height caps — portrait stays portrait, landscape stays
     landscape, nothing is stretched or cropped. */
  .photo-card img {
    max-width: 100%; max-height: 2.9in; width: auto; height: auto; display: block;
  }
  .photo-card figcaption {
    margin-top: 7px; font-size: 10.5px; font-weight: 600;
    letter-spacing: 0.12em; text-transform: uppercase; color: var(--cyan);
  }
  .section-gap { height: 0.25in; }

  .action-list { margin: 0.1in 0 0 0.25in; max-width: 6in; }
  .action-list li { font-size: 12.5px; line-height: 1.8; padding-left: 6px; }
  .action-list li::marker { color: var(--cyan); font-weight: 700; }

  /* Quarterly summary page */
  .qtr-label {
    color: var(--gray); font-size: 14px; font-weight: 700;
    letter-spacing: 0.14em; text-transform: uppercase;
    text-decoration: underline; text-underline-offset: 4px;
    margin: 0.32in 0 0.12in;
  }
  .qtr-bullets { margin-left: 0.45in; }
  .qtr-bullets li { font-size: 13px; font-weight: 700; line-height: 1.9; }
  .qtr-bullets li::marker { color: var(--ink); }
  .next-step-box {
    border: 3px solid var(--cyan); margin-top: 0.35in;
    padding: 0.22in 0.28in;
  }
  .next-step-box h3 {
    font-size: 17px; font-weight: 700; letter-spacing: 0.02em;
  }
  .next-step-box p {
    font-size: 13px; font-weight: 600; line-height: 1.75;
    margin-top: 10px; color: #444;
  }

  /* Enhancement cards */
  .rec-card {
    border: 1.5px solid #e7e7e7; border-left: 5px solid var(--cyan);
    border-radius: 5px; padding: 0.18in 0.25in; margin-bottom: 0.18in;
  }
  .rec-card h3 { font-size: 13px; font-weight: 700; }
  .rec-card p { font-size: 11.5px; line-height: 1.6; margin-top: 5px; }
  .rec-card .benefit { color: var(--deep); font-weight: 600; }

  .next-step {
    margin-top: 0.25in; padding: 0.2in 0.25in; background: #f2fafd;
    border-radius: 5px; font-size: 12px; line-height: 1.6; color: var(--deep);
    font-weight: 600;
  }

  /* Signature */
  .signature { margin-top: 0.6in; }
  .signature .sig-label {
    font-size: 13px; font-weight: 700; letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .sig-row { display: flex; gap: 0.6in; align-items: flex-end; margin-top: 0.45in; }
  .sig-cell { width: 3in; border-bottom: 1px solid #cfcfcf; text-align: center; }
  .sig-cell .script { font-family: 'Allura', cursive; font-size: 42px; line-height: 1; }
  .sig-cell .date-line { font-size: 13px; padding-bottom: 10px; }
  .sig-name { font-size: 11px; margin-top: 6px; text-align: center; width: 3in; }
`;
