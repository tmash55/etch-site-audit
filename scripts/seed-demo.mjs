// Seeds demo data for a PM: 20 properties + May/June audit activity.
// Run: node scripts/seed-demo.mjs
import { readFileSync } from "node:fs";
import crypto from "node:crypto";

const PM_ID = "7841cc3e-967f-4ded-9690-1a718443a0a0";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const auth = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: KEY, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "admin@etchoutdoor.com", password: "EtchDemo2026!" }),
}).then((r) => r.json());
const TOKEN = auth.access_token;
if (!TOKEN) throw new Error("admin login failed");

async function insert(table, rows, returning = "id") {
  const res = await fetch(`${URL}/rest/v1/${table}?select=${returning}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(rows),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${table}: ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

const iso = (y, mo, d, h, mi) => new Date(Date.UTC(y, mo - 1, d, h, mi)).toISOString();
const pick = (arr, i) => arr[i % arr.length];

// ---- 20 properties, Des Moines metro ----
const PROPERTIES = [
  ["Prairie Trail Office Park", "1305 SW Vintage Pkwy", "Ankeny", "50023", "Marcia Hollenbeck", "515-555-0117"],
  ["Glen Oaks Country Club", "1401 Glen Oaks Dr", "West Des Moines", "50266", "Stu Pemberton", "515-555-0182"],
  ["Jordan Creek Town Center West", "101 Jordan Creek Pkwy", "West Des Moines", "50266", "Renata Vos", "515-555-0144"],
  ["Copper Ridge Apartments", "5210 NE Copper Ridge Ln", "Altoona", "50009", "Dewayne Slagle", "515-555-0136"],
  ["Brightside Pediatrics Campus", "2900 Westown Pkwy", "West Des Moines", "50266", "Dr. Anjali Rao", "515-555-0171"],
  ["Saylor Creek HOA", "6815 NW Beaver Dr", "Johnston", "50131", "Patti Kruckenberg", "515-555-0109"],
  ["The Foundry at Mills Civic", "6600 Mills Civic Pkwy", "West Des Moines", "50266", "Grant Okafor", "515-555-0163"],
  ["Heritage Pointe Senior Living", "2705 86th St", "Urbandale", "50322", "Lorraine Bidwell", "515-555-0128"],
  ["Twin Gates Business Park", "4400 114th St", "Urbandale", "50322", "Cal Brandsma", "515-555-0151"],
  ["Maple & Main Restaurant Group", "215 Main St", "Ames", "50010", "Sofia Terronez", "515-555-0192"],
  ["Easter Lake Estates HOA", "3450 Easter Lake Dr", "Des Moines", "50320", "Hank Vandermeer", "515-555-0113"],
  ["Northgate Church Campus", "9000 NW 62nd Ave", "Johnston", "50131", "Pastor Glenn Soderquist", "515-555-0147"],
  ["The Wexford Residence", "4112 Foster Dr", "Des Moines", "50312", "Camille Wexford", "515-555-0175"],
  ["Cedar Bend Medical Plaza", "1825 SE Delaware Ave", "Ankeny", "50021", "Tom Frischmeyer", "515-555-0158"],
  ["Raccoon River Brew Works", "316 Court Ave", "Des Moines", "50309", "Mickey Daugherty", "515-555-0139"],
  ["Sunstone Villas", "880 S 51st St", "West Des Moines", "50265", "Iris Palomares", "515-555-0166"],
  ["Quarry Springs Office Commons", "2829 Westown Pkwy", "West Des Moines", "50266", "Bert Niedermann", "515-555-0121"],
  ["Lakepoint Event Center", "1250 NW Prairie Lakes Dr", "Ankeny", "50023", "Dana Okonkwo", "515-555-0185"],
  ["Fox Hollow Townhomes", "7300 Fox Hollow Ct", "Clive", "50325", "Russ Tjaden", "515-555-0102"],
  ["The Atwood Building", "505 5th Ave", "Des Moines", "50309", "Priya Venkataraman", "515-555-0194"],
];

// nature-leaning picsum ids for believable site photos
const PHOTO_IDS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 27, 28, 29, 33, 37, 38, 41, 46, 47, 49, 50, 55, 76, 88, 95, 110, 120, 124, 133, 137, 141, 152, 164, 167, 184, 188, 190];

const CATS = ["looks_good", "looks_good", "needs_improvement", "upsell", "other"];
const CAPTIONS = {
  looks_good: ["Turf thick and even at the main entrance", "Shrub beds freshly edged and weed-free", "Irrigation heads all functioning on zone 2", "Seasonal color rotation looking sharp", "Mulch depth consistent along front walk"],
  needs_improvement: ["Thin turf strip along the east parking lot", "Browning patches near the loading dock", "Mulch washed out at the north bed", "Volunteer weeds in the rock border", "Low spot holding water by the sign"],
  upsell: ["Great candidate for landscape lighting", "Bed expansion opportunity at the entry", "Drip conversion would cut water use here", "Open corner suited for ornamental planting", "Patio extension would activate this space"],
  other: ["Overview from the southwest corner", "Street view of the frontage", "Back-of-house service area", "Detention pond bank", "Walkway approach"],
};
const NOTES = [
  "Walked the full frontage and both side beds. Turf is holding up well despite the heat. East strip needs aeration and overseed this fall. Irrigation checked — all zones cycling.",
  "Property presents well overall. Flagged mulch washout on the north bed after last week's storms. Owner asked about adding landscape lighting at the entry — good upsell conversation.",
  "Crew did a clean job on edging this rotation. Two bare patches behind the monument sign need attention. Recommended drip conversion for the planters.",
  "Spring annuals transitioned to summer rotation. Found a stuck rotor on zone 4, fixed on site. Walkway joints need a weed treatment pass.",
  "Good month — everything on schedule. Noted some compaction in the high-traffic lawn panel; suggested core aeration. Owner happy with the new bed design.",
];

const SUMMARIES = [
  "is presenting beautifully this month, with healthy turf across the primary frontage and clean, well-defined bed lines. A couple of focused improvements will keep things on track heading into the heat of summer.",
  "remains in strong overall condition. The core landscape is performing well, and this visit surfaced a few targeted opportunities that will protect the property's curb appeal through the season.",
  "showed solid progress this visit. Turf density continues to improve, irrigation is running as designed, and the maintenance program is keeping the high-visibility areas sharp.",
];

function copyJson(name, ownerName, monthLabel, photoRows) {
  const photo_captions = {};
  for (const p of photoRows) photo_captions[p.id] = p.caption;
  return {
    executive_summary: `${name} ${pick(SUMMARIES, name.length)} Highlights and recommended next steps are detailed below.`,
    overall_condition: pick(["Good", "Excellent", "Good", "Fair"], name.length),
    looks_good: {
      heading: "What's Looking Great",
      body: "Turf across the main entrance is thick and well-established, and the bed edges are crisp from this rotation's detail work. Irrigation coverage checked out across all zones during the walk-through.",
    },
    improvements: {
      heading: "Opportunities for Improvement",
      body: "A few areas need focused attention: thin turf along the east edge, mulch washout from recent storms, and weed pressure in the rock borders.",
      action_items: [
        "Core-aerate and overseed the thin turf panel",
        "Top-dress mulch on the affected beds",
        "Schedule a targeted weed treatment pass",
      ],
    },
    enhancements: {
      body: "Two enhancement opportunities stood out this month that would elevate the property further.",
      recommendations: [
        { title: "Landscape lighting at the main entry", description: "Low-voltage uplighting on the entry trees and monument sign would extend curb appeal into the evening hours." },
        { title: "Drip irrigation conversion", description: "Converting the entry planters to drip would cut water use and improve plant health through summer." },
      ],
    },
    highlight_bullets: ["Entrance turf thick and healthy", "All irrigation zones functioning", "Bed edges freshly detailed"],
    observation_bullets: ["East turf strip needs aeration", "Mulch washout on north bed", "Weed pressure in rock borders"],
    recommended_next_step: "Approve the fall aeration and overseed so the east turf panel recovers before winter.",
    additional_opportunities: "Bed expansion at the entry corner and seasonal color upgrades are available when the budget allows.",
    photo_captions,
    email_body: `Hi ${ownerName.split(" ")[0]},\n\nYour ${monthLabel} site audit for ${name} is attached. The property is looking strong overall — we've flagged a few focused improvements and a couple of enhancement ideas inside.\n\nHappy to walk through any of it on your next visit.\n\nBest,\nTyler\nEtch Outdoor Living`,
  };
}

// ---- build everything ----
console.log("inserting properties…");
const propRows = PROPERTIES.map(([name, addr, city, zip, owner, phone], i) => ({
  name,
  address_line_1: addr,
  address_line_2: null,
  city,
  state: "IA",
  postal_code: zip,
  owner_contact_name: owner,
  owner_contact_email: `${owner.toLowerCase().replace(/[^a-z ]/g, "").trim().split(/\s+/).slice(-1)[0]}.${i}@example.com`,
  owner_contact_phone: phone,
  external_source: "manual",
  assigned_pm_user_id: PM_ID,
  created_at: iso(2026, 4, 18 + (i % 12), 14 + (i % 4), (i * 7) % 60),
}));
const props = await insert("properties", propRows, "id,name,owner_contact_name,owner_contact_email");
console.log(`✓ ${props.length} properties`);

// May: first 16 sent. June: 6 sent, 2 approved, 2 generated, 3 draft, 7 untouched.
const plans = [];
props.forEach((p, i) => {
  if (i < 16) plans.push({ p, i, month: "2026-05-01", label: "May 2026", status: "sent", day: 2 + Math.floor(i * 1.6) });
});
props.forEach((p, i) => {
  let status = null;
  if (i < 6) status = "sent";
  else if (i < 8) status = "approved";
  else if (i < 10) status = "generated";
  else if (i < 13) status = "draft";
  if (status) plans.push({ p, i, month: "2026-06-01", label: "June 2026", status, day: status === "sent" ? 2 + i : 8 + (i % 4) });
});

console.log("inserting audits…");
const auditRows = plans.map((pl, i) => {
  const [y, mo] = [2026, pl.month === "2026-05-01" ? 5 : 6];
  const start = iso(y, mo, pl.day, 13 + (i % 3), (i * 11) % 60);
  const submitted = ["generated", "approved", "sent"].includes(pl.status) ? iso(y, mo, pl.day, 15, (i * 13) % 60) : null;
  const approved = ["approved", "sent"].includes(pl.status) ? iso(y, mo, pl.day, 16, (i * 17) % 60) : null;
  const sentAt = pl.status === "sent" ? iso(y, mo, pl.day, 16, 30 + (i % 29)) : null;
  pl.times = { start, submitted, approved, sentAt, y, mo };
  return {
    property_id: pl.p.id,
    pm_user_id: PM_ID,
    audit_month: pl.month,
    status: pl.status,
    template: pick(["standard", "standard", "quarterly", "minimal"], pl.i),
    created_at: start,
    updated_at: sentAt ?? approved ?? submitted ?? start,
    submitted_at: submitted,
    approved_at: approved,
    sent_at: sentAt,
  };
});
const audits = await insert("audits", auditRows, "id,property_id,audit_month");
plans.forEach((pl, i) => (pl.auditId = audits[i].id));
console.log(`✓ ${audits.length} audits`);

console.log("inserting notes + photos…");
await insert(
  "audit_notes",
  plans.map((pl, i) => ({
    audit_id: pl.auditId,
    raw_text: pick(NOTES, i),
    transcript: i % 3 === 0 ? "Quick voice note from the truck — overall the site looks good, flagging the east turf strip again and the mulch washout. Owner wants pricing on lighting." : null,
    audio_url: null,
    created_at: pl.times.start,
    updated_at: iso(pl.times.y, pl.times.mo, pl.day, 14, (i * 19) % 60),
  })),
  "id"
);

const photoRows = [];
let photoIdx = 0;
for (const pl of plans) {
  const n = 3 + (pl.i % 3);
  pl.photos = [];
  for (let k = 0; k < n; k++) {
    const cat = CATS[(photoIdx + k) % CATS.length];
    const row = {
      audit_id: pl.auditId,
      storage_path: `demo/${crypto.randomUUID()}.jpg`,
      storage_url: `https://picsum.photos/id/${PHOTO_IDS[photoIdx % PHOTO_IDS.length]}/1200/900`,
      thumbnail_url: null,
      category: cat,
      caption: pick(CAPTIONS[cat], photoIdx),
      ai_caption: null,
      sort_order: k,
      taken_at: null,
      created_at: iso(pl.times.y, pl.times.mo, pl.day, 13, ((pl.i + k) * 9) % 60),
    };
    photoRows.push(row);
    pl.photos.push(row);
    photoIdx++;
  }
}
const photoIds = await insert("audit_photos", photoRows, "id");
photoRows.forEach((r, i) => (r.id = photoIds[i].id));
console.log(`✓ ${photoRows.length} photos`);

console.log("inserting reports + email events…");
const reportPlans = plans.filter((pl) => pl.status !== "draft");
const reportRows = reportPlans.map((pl) => ({
  audit_id: pl.auditId,
  version: 1,
  title: `${pl.p.name} — ${pl.label} Site Audit`,
  html_url: null,
  pdf_path: null,
  pdf_url: null,
  generated_copy_json: copyJson(pl.p.name, pl.p.owner_contact_name, pl.label, pl.photos),
  approved_by_user_id: pl.times.approved ? PM_ID : null,
  approved_at: pl.times.approved,
  sent_at: pl.times.sentAt,
  created_at: pl.times.submitted,
}));
const reports = await insert("reports", reportRows, "id,audit_id");
reportPlans.forEach((pl, i) => (pl.reportId = reports[i].id));

// one regenerated report for the activity feed
const regen = reportPlans.find((pl) => pl.month === "2026-06-01" && pl.status === "sent");
if (regen) {
  await insert("reports", [{
    audit_id: regen.auditId,
    version: 2,
    title: `${regen.p.name} — ${regen.label} Site Audit`,
    html_url: null,
    pdf_path: null,
    pdf_url: null,
    generated_copy_json: copyJson(regen.p.name, regen.p.owner_contact_name, regen.label, regen.photos),
    approved_by_user_id: PM_ID,
    approved_at: regen.times.approved,
    sent_at: regen.times.sentAt,
    created_at: iso(regen.times.y, regen.times.mo, regen.day, 15, 45),
  }], "id");
}

const sentPlans = reportPlans.filter((pl) => pl.status === "sent");
await insert(
  "email_events",
  sentPlans.map((pl) => ({
    report_id: pl.reportId,
    audit_id: pl.auditId,
    recipient_email: pl.p.owner_contact_email,
    subject: `${pl.p.name} — ${pl.label} Site Audit`,
    body_text: `Hi ${pl.p.owner_contact_name.split(" ")[0]}, your ${pl.label} site audit report is attached.`,
    provider_message_id: null,
    status: "queued",
    event_payload_json: { stub: true, demo: true },
    created_at: pl.times.sentAt,
  })),
  "id"
);
console.log(`✓ ${reportPlans.length + (regen ? 1 : 0)} reports, ${sentPlans.length} email events`);

console.log("\nPDF-RENDER CANDIDATES (recent, for real pdf_url):");
for (const pl of plans.filter((x) => x.month === "2026-06-01" && x.status !== "draft").slice(0, 6)) {
  console.log(pl.auditId, "—", pl.p.name);
}
console.log("\nDONE");
