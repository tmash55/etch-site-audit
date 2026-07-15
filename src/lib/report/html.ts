import type {
  AuditPhoto,
  JobDetails,
  Property,
  ReportCopy,
  ReportTemplate,
} from "@/lib/types";
import { REPORT_TEMPLATES } from "@/lib/types";
import { ETCH_LOGO_DATA_URI } from "./logo";

/**
 * Renders the Etch report as a standalone HTML document in one of three
 * layouts: the customer-facing standard / quarterly site audits, and the
 * internal job_packet (scope of work, blank services table, optional site map,
 * photos + sign-off). All share Etch's design language: letterspaced masthead,
 * cyan section bars, "WE GROW TOGETHER" footer, script signature.
 */
export interface ReportData {
  property: Property;
  copy: ReportCopy;
  photos: AuditPhoto[];
  pmName: string;
  pmPhone: string | null;
  auditMonthLabel: string;
  auditDateLabel: string;
  // Optional aerial/site map the PM uploaded; only used by the job packet.
  jobMapUrl?: string | null;
  // Job-packet-only fields the PM entered (crew, hours, budget, etc.).
  jobDetails?: JobDetails | null;
}

export function buildReportHtml(
  template: ReportTemplate,
  data: ReportData
): string {
  const pages =
    template === "quarterly"
      ? quarterlyPages(data)
      : template === "job_packet"
        ? jobPacketPages(data)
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
    (content, i) =>
      `<div class="page"><div class="page-body">${content}</div>${footer(i + 1)}</div>`
  )
  .join("\n")}
</body>
</html>`;
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function standardPages(d: ReportData): string[] {
  const good = byCategory(d.photos, ["looks_good"]);
  const improve = byCategory(d.photos, ["needs_improvement", "upsell"]);

  return [
    coverPage(d, "standard"),

    ...photoSectionPages("Highlights", good, d.copy, {
      lead: `<p class="body-copy"><strong>${esc(d.copy.looks_good.heading)}</strong><br/>${esc(d.copy.looks_good.body)}</p>`,
    }),

    ...photoSectionPages("Observations", improve, d.copy, {
      lead: `<p class="body-copy"><strong>${esc(d.copy.improvements.heading)}</strong><br/>${esc(d.copy.improvements.body)}</p>`,
      tail: actionList(d.copy.improvements.action_items),
    }),

    ...enhancementRecommendationPages(d),
    `${masthead()}
     ${signature(d)}`,
  ];
}

function quarterlyPages(d: ReportData): string[] {
  const good = byCategory(d.photos, ["looks_good"]);
  const improve = byCategory(d.photos, ["needs_improvement"]);
  const upsell = byCategory(d.photos, ["upsell"]);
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

  // Site summary & recommendations — the QRTLY template's sell page
  const summaryPage = `${sectionBar("Site Summary and Recommendations")}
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
     }`;

  // Enhancement photos paginate like the other sections; recommendation cards
  // get their own pages so neither block can crowd or overlap the other.
  const enhancementPages = upsell.length
    ? photoSectionPages("Enhancement Suggestion", upsell, c)
    : [
        `${sectionBar("Enhancement Suggestion")}
         <p class="body-copy">${esc(c.enhancements?.body ?? "No enhancement photos were captured this visit.")}</p>`,
      ];

  return [
    coverPage(d, "quarterly"),
    summaryPage,
    ...photoSectionPages("Highlights", good, c),
    ...photoSectionPages("Observations", improve, c),
    ...enhancementPages,
    ...enhancementRecommendationPages(d),
    `${masthead()}
     ${signature(d)}`,
  ];
}

/* ------------------------------------------------------------------ */
/* Job packet — internal crew document                                 */
/* ------------------------------------------------------------------ */

function jobPacketPages(d: ReportData): string[] {
  const pages = [jobPacketCover(d), jobPacketServices(), ...jobPacketPhotoPages(d)];
  // Site map sits on its own page, only when the PM uploaded one.
  if (d.jobMapUrl) pages.splice(2, 0, jobPacketMap(d));
  return pages;
}

function jobPacketCover(d: ReportData): string {
  const p = d.property;
  const jd = d.jobDetails ?? {};
  // PM-entered scope wins; otherwise fall back to the audit's exec summary.
  const scope = (jd.scope_of_work ?? d.copy.executive_summary ?? "").trim();
  const items = d.copy.improvements?.action_items ?? [];

  // "Label: value" line — prints the entered value, or a blank fill-in rule.
  const spec = (label: string, value?: string) =>
    `<div class="jp-spec"><span>${label}</span>${
      value && value.trim()
        ? `<strong>${esc(value.trim())}</strong>`
        : `<i class="jp-blank-inline"></i>`
    }</div>`;

  const salesRep = [jd.sales_rep_name, jd.sales_rep_phone]
    .filter((s) => s && s.trim())
    .map((s) => esc(s!.trim()))
    .join(" · ");

  return `<div class="jp-head">
    <div class="jp-head-left">
      <div class="label sm">Opportunity</div>
      <div class="jp-opp">${esc(p.name)}</div>
      <div class="jp-brand">ETCH Outdoor Living</div>
    </div>
    <img class="jp-logo" src="${ETCH_LOGO_DATA_URI}" alt="etch" />
  </div>

  <div class="jp-meta">
    <div class="jp-meta-col">
      <div class="jp-line"><span>Production Manager</span><strong>${esc(d.pmName)}</strong></div>
      ${d.pmPhone ? `<div class="jp-line"><span>Phone</span><strong>${esc(d.pmPhone)}</strong></div>` : ""}
      ${salesRep ? `<div class="jp-line"><span>Sales Rep</span><strong>${salesRep}</strong></div>` : ""}
    </div>
    <div class="jp-meta-col">
      <div class="jp-line"><span>Primary Contact</span><strong>${esc(p.owner_contact_name)}</strong></div>
      ${p.owner_contact_phone ? `<div class="jp-line"><span>Contact Phone</span><strong>${esc(p.owner_contact_phone)}</strong></div>` : ""}
    </div>
  </div>
  <div class="jp-line jp-address"><span>Property Address</span><strong>${esc(p.address_line_1)}, ${esc(p.city)}, ${esc(p.state)} ${esc(p.postal_code)}</strong></div>

  <div class="jp-rule"></div>

  ${sectionBar("Scope of Work")}
  ${
    scope
      ? `<p class="body-copy"><strong>Client Conversations &amp; Expectations:</strong> ${esc(scope)}</p>`
      : `<p class="body-copy"><strong>Client Conversations &amp; Expectations:</strong></p>
         <div class="jp-fill-lines"><div></div><div></div><div></div></div>`
  }
  ${
    items.length
      ? `<div class="jp-sub">Work to be performed</div>${bullets(items)}`
      : ""
  }

  <div class="jp-specs">
    ${spec("Crew Size", jd.crew_size)}
    ${spec("Budgeted Hours", jd.budgeted_hours)}
    ${spec("Tentative Duration", jd.tentative_duration)}
    ${spec("Estimated Budget", jd.estimated_budget)}
  </div>`;
}

function jobPacketServices(): string {
  // Intentionally blank — the crew fills the table in by hand on the printed
  // packet (per Etch's workflow).
  const blankRows = Array.from(
    { length: 8 },
    () =>
      `<tr><td></td><td></td><td></td><td class="num"></td><td></td></tr>`
  ).join("");

  return `${sectionBar("Services")}
  <p class="jp-note">Listed in the order they should be completed. Fill in on site.</p>
  <table class="jp-table">
    <thead>
      <tr>
        <th>Ticket Label</th>
        <th>Reflected Service</th>
        <th>Client Expectation</th>
        <th class="num">Est. Hrs</th>
        <th>Tools Needed</th>
      </tr>
    </thead>
    <tbody>${blankRows}</tbody>
  </table>`;
}

function jobPacketMap(d: ReportData): string {
  const p = d.property;
  return `<div class="jp-map-head">
    <img class="jp-logo sm" src="${ETCH_LOGO_DATA_URI}" alt="etch" />
    <div>
      <div class="jp-opp sm">${esc(p.name)}</div>
      <div class="address">${esc(p.address_line_1)}, ${esc(p.city)}, ${esc(p.state)} ${esc(p.postal_code)}</div>
    </div>
  </div>
  ${sectionBar("Site Map")}
  <div class="jp-map"><img src="${d.jobMapUrl}" alt="Site map" /></div>`;
}

function jobPacketPhotoPages(d: ReportData): string[] {
  const groups = chunk(d.photos, 4);
  if (!groups.length) {
    return [
      `${sectionBar("Site Photos")}
       <p class="body-copy">No photos were captured for this job.</p>
       ${jobPacketSignature()}`,
    ];
  }

  return groups.map(
    (photos, i) => `${sectionBar(i === 0 ? "Site Photos" : "Site Photos (cont.)")}
      ${jobPacketPhotoGrid(photos, d.copy)}
      ${i === groups.length - 1 ? jobPacketSignature() : ""}`
  );
}

function jobPacketPhotoGrid(photos: AuditPhoto[], copy: ReportCopy): string {
  return `<div class="jp-photo-grid">
    ${photos
      .map((p) => {
        const cap = esc(copy.photo_captions[p.id] ?? p.ai_caption ?? p.caption ?? "");
        return `<figure class="jp-photo">
          <img src="${p.storage_url}" alt="" />
          ${cap ? `<figcaption>${cap}</figcaption>` : ""}
        </figure>`;
      })
      .join("\n")}
  </div>`;
}

function jobPacketSignature(): string {
  return `<div class="jp-sign">
    <div class="sig-label">Production Manager Sign-Off</div>
    <div class="jp-sign-row">
      <div class="jp-sign-cell"><div class="jp-sign-line"></div><span>Print</span></div>
      <div class="jp-sign-cell"><div class="jp-sign-line"></div><span>Signature</span></div>
      <div class="jp-sign-cell sm"><div class="jp-sign-line"></div><span>Date</span></div>
    </div>
  </div>`;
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
        <div class="label sm audit-date-label">Audit &amp; Photos Taken</div>
        <div class="value">${esc(d.auditDateLabel)}</div>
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

function enhancementRecommendationPages(d: ReportData): string[] {
  const enhancement = d.copy.enhancements;
  if (!enhancement?.recommendations.length) return [];

  return chunk(enhancement.recommendations, 2).map((recommendations, i, groups) => {
    const first = i === 0;
    const last = i === groups.length - 1;
    return `${sectionBar(first ? "Enhancement Recommendations" : "Enhancement Recommendations (cont.)")}
      ${
        first
          ? `<p class="body-copy"><strong>${esc(enhancement.heading)}</strong><br/>${esc(enhancement.body)}</p>`
          : ""
      }
      ${recommendations.map(recCard).join("\n")}
      ${last ? NEXT_STEP_CTA : ""}`;
  });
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
      <div class="sig-cell"><div class="date-line">${esc(d.auditDateLabel)}</div></div>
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

const PHOTOS_PER_FULL_PAGE = 4;
const PHOTOS_PER_TEXT_PAGE = 2;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Builds one or more report pages for a titled photo section. Photo-only
 * pages hold a 2x2 grid; pages that also contain narrative or action items
 * hold one row. That keeps text, captions, and the footer from competing for
 * the same vertical space while still including every selected photo.
 */
function photoSectionPages(
  title: string,
  photos: AuditPhoto[],
  copy: ReportCopy,
  opts: { lead?: string; tail?: string } = {}
): string[] {
  const { lead = "", tail = "" } = opts;

  if (!photos.length) {
    if (lead && tail) {
      return [
        `${sectionBar(title)}\n${lead}`,
        `${sectionBar(`${title} (cont.)`)}\n${tail}`,
      ];
    }
    return lead || tail ? [`${sectionBar(title)}\n${lead || tail}`] : [];
  }

  const groups: AuditPhoto[][] = [];
  let remaining = photos.slice();

  // Reserve a shorter first page whenever narrative copy is present.
  if (lead) {
    groups.push(remaining.slice(0, PHOTOS_PER_TEXT_PAGE));
    remaining = remaining.slice(PHOTOS_PER_TEXT_PAGE);
  }

  while (remaining.length) {
    let size = Math.min(PHOTOS_PER_FULL_PAGE, remaining.length);
    // Leave at most one row for a final page that also has action items.
    if (tail && remaining.length > PHOTOS_PER_TEXT_PAGE && remaining.length <= 6) {
      size = remaining.length - PHOTOS_PER_TEXT_PAGE;
    } else if (tail && remaining.length <= PHOTOS_PER_TEXT_PAGE) {
      size = remaining.length;
    }
    groups.push(remaining.slice(0, size));
    remaining = remaining.slice(size);
  }

  // A page containing both lead and tail copy is the riskiest layout. Give
  // the tail its own continuation page when there were not enough photos to
  // naturally create one.
  const tailNeedsOwnPage = Boolean(tail && lead && groups.length === 1);
  if (tailNeedsOwnPage) groups.push([]);

  return groups.map((group, i) => {
    const bar = sectionBar(i === 0 ? title : `${title} (cont.)`);
    const first = i === 0 ? lead : "";
    const last = i === groups.length - 1 ? tail : "";
    return `${bar}
     ${first}
     ${group.length ? photoGrid(group, copy) : ""}
     ${last}`;
  });
}

function photoGrid(
  photos: AuditPhoto[],
  copy: ReportCopy
): string {
  if (!photos.length) return "";
  // The paginator passes at most four photos. Count-based classes let a lone
  // image render larger while 3–4 photos use a compact 2×2 layout.
  const n = photos.length;
  return `<div class="photo-grid pg-${n}">
    ${photos
      .map((p) => {
        const cap = esc(copy.photo_captions[p.id] ?? p.ai_caption ?? p.caption ?? "");
        return `<figure class="photo-card">
        <div class="photo-inner">
          <img src="${p.storage_url}" alt="" />
          ${cap ? `<figcaption>${cap}</figcaption>` : ``}
        </div>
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

function footer(num: number): string {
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
  @page { size: Letter; margin: 0; }
  :root {
    --cyan: #0fa9da;
    --deep: #0c5f78;
    --ink: #1f1f1f;
    --gray: #9b9b9b;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { font-family: 'Montserrat', sans-serif; color: var(--ink); }
  body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  p, li, h1, h2, h3, strong, .value, .property-name, .address,
  .section-bar, figcaption { overflow-wrap: anywhere; }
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
  .page-body { display: flow-root; transform-origin: top left; }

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
  .label.audit-date-label { font-size: 11px; letter-spacing: 0.12em; }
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
  /* Photo sizing responds to the number on each automatically generated page:
     one image gets the full row; larger groups use a 2x2 grid. */
  .photo-grid {
    display: grid; gap: 0.3in; margin: 0.3in 0 0.35in; align-items: start;
  }
  .photo-grid.pg-1 { grid-template-columns: 1fr; }
  .photo-grid.pg-2,
  .photo-grid.pg-3,
  .photo-grid.pg-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .photo-card {
    width: 100%; min-width: 0; display: flex;
    justify-content: center; break-inside: avoid;
  }
  /* Start at the card width so intrinsic image sizing has a stable containing
     block. The PDF renderer narrows this wrapper to the image's measured width
     after all photos load, keeping captions aligned without min-content's
     one-character-column failure mode. */
  .photo-inner { width: 100%; max-width: 100%; }
  /* Preserve every photo's natural aspect ratio. Count-specific caps allow a
     single image to render larger while keeping 2x2 pages clear of captions. */
  .photo-card img {
    max-width: 100%; width: auto; height: auto; display: block;
    margin: 0 auto;
  }
  .photo-grid.pg-1 .photo-card img { max-height: 5.2in; }
  .photo-grid.pg-2 .photo-card img { max-height: 3.5in; }
  .photo-grid.pg-3 .photo-card img,
  .photo-grid.pg-4 .photo-card img { max-height: 2.55in; }
  .photo-card figcaption {
    margin-top: 7px; font-size: 10.5px; font-weight: 600;
    letter-spacing: 0.12em; text-transform: uppercase; color: var(--cyan);
    overflow-wrap: anywhere; line-height: 1.4;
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
    break-inside: avoid;
  }
  .rec-card h3 { font-size: 13px; font-weight: 700; }
  .rec-card p { font-size: 11.5px; line-height: 1.6; margin-top: 5px; }
  .rec-card .benefit { color: var(--deep); font-weight: 600; }

  .next-step {
    margin-top: 0.25in; padding: 0.2in 0.25in; background: #f2fafd;
    border-radius: 5px; font-size: 12px; line-height: 1.6; color: var(--deep);
    font-weight: 600; break-inside: avoid;
  }

  /* Signature */
  .signature { margin-top: 0.6in; break-inside: avoid; }
  .signature .sig-label {
    font-size: 13px; font-weight: 700; letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .sig-row { display: flex; gap: 0.6in; align-items: flex-end; margin-top: 0.45in; }
  .sig-cell { width: 3in; border-bottom: 1px solid #cfcfcf; text-align: center; }
  .sig-cell .script { font-family: 'Allura', cursive; font-size: 42px; line-height: 1; }
  .sig-cell .date-line { font-size: 13px; padding-bottom: 10px; }
  .sig-name { font-size: 11px; margin-top: 6px; text-align: center; width: 3in; }

  /* ---- Job packet (internal crew document) ---- */
  .jp-head { display: flex; justify-content: space-between; align-items: flex-start; }
  .jp-opp { font-size: 26px; font-weight: 800; letter-spacing: 0.01em; margin-top: 2px; }
  .jp-opp.sm { font-size: 18px; }
  .jp-brand { font-size: 15px; font-weight: 700; color: var(--cyan); margin-top: 2px; }
  .jp-logo { height: 64px; }
  .jp-logo.sm { height: 40px; }

  .jp-meta { display: flex; gap: 0.5in; margin-top: 0.4in; }
  .jp-meta-col { flex: 1; }
  .jp-line { display: flex; justify-content: space-between; gap: 0.2in; font-size: 12.5px; padding: 5px 0; border-bottom: 1px solid #eee; }
  .jp-line span { color: var(--gray); font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; font-size: 10.5px; align-self: center; }
  .jp-line strong { text-align: right; }
  .jp-address { margin-top: 0.12in; }
  .jp-rule { height: 2px; background: var(--deep); margin: 0.32in 0 0.05in; }

  .jp-sub { margin-top: 0.22in; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--deep); }
  .jp-fill-lines { margin-top: 0.1in; }
  .jp-fill-lines div { border-bottom: 1px solid #cfcfcf; height: 0.32in; }

  .jp-specs { margin-top: 0.35in; }
  .jp-spec { display: flex; align-items: baseline; gap: 10px; font-size: 13px; padding: 6px 0; }
  .jp-spec span { font-weight: 700; min-width: 1.9in; }
  .jp-spec strong { font-weight: 500; }
  .jp-blank-inline { display: inline-block; flex: 1; border-bottom: 1.5px solid #bdbdbd; height: 0.9em; }

  .jp-note { font-size: 11px; color: var(--gray); margin: 0.18in 0 0.14in; font-style: italic; }
  .jp-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 0.1in; }
  .jp-table th { background: var(--cyan); color: #fff; text-align: left; padding: 8px 9px; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
  .jp-table th.num, .jp-table td.num { width: 0.7in; text-align: center; }
  .jp-table td { border: 1px solid #d8d8d8; height: 0.62in; padding: 6px 9px; vertical-align: top; }
  .jp-table thead th { border: 1px solid var(--cyan); }

  .jp-map-head { display: flex; align-items: center; gap: 0.2in; margin-bottom: 0.25in; }
  .jp-map { margin-top: 0.2in; }
  .jp-map img { width: 100%; max-height: 7.4in; object-fit: contain; display: block; }

  .jp-photo-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.28in; margin: 0.3in 0 0.4in; }
  .jp-photo { break-inside: avoid; }
  .jp-photo img { width: 100%; height: 2.35in; object-fit: contain; background: #f5f7f8; display: block; border-radius: 4px; }
  .jp-photo figcaption { margin-top: 6px; font-size: 10.5px; line-height: 1.35; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--cyan); overflow-wrap: anywhere; }

  .jp-sign { margin-top: 0.5in; }
  .jp-sign-row { display: flex; gap: 0.4in; margin-top: 0.4in; }
  .jp-sign-cell { flex: 1; }
  .jp-sign-cell.sm { flex: 0 0 2in; }
  .jp-sign-line { border-bottom: 1px solid #9b9b9b; height: 0.5in; }
  .jp-sign-cell span { display: block; margin-top: 6px; font-size: 10px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--gray); }
`;
