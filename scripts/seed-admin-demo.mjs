// Rich multi-PM demo data for the admin/CEO pitch.
// IMPORTANT: never touches existing properties. Creates NEW properties named
// "TEST · …" so the demo data is obvious and removable. Run once after a reset.
// Cleanup later: delete from properties where name like 'TEST · %';
// Run: node scripts/seed-admin-demo.mjs
import { readFileSync } from "node:fs";
import crypto from "node:crypto";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])
);
const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const SK = env.SUPABASE_SECRET_KEY;
const H = { apikey: SK, Authorization: `Bearer ${SK}`, "Content-Type": "application/json" };

const iso = (y, mo, d, h, mi) => new Date(Date.UTC(y, mo - 1, d, h, mi)).toISOString();
const pick = (arr, i) => arr[i % arr.length];
const rint = (lo, hi, i) => lo + ((i * 2654435761) % (hi - lo + 1));

async function rest(path, opts = {}) {
  const res = await fetch(`${URL}/rest/v1/${path}`, { headers: H, ...opts });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path}: ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}
async function insert(table, rows) {
  return rest(`${table}?select=*`, {
    method: "POST",
    headers: { ...H, Prefer: "return=representation" },
    body: JSON.stringify(rows),
  });
}

// --- 1. ensure two demo PMs exist (believable names) ---
const DEMO_PMS = [
  { email: "marcus@etchoutdoor.com", name: "Marcus Lowe" },
  { email: "dana@etchoutdoor.com", name: "Dana Whitfield" },
];
const DEMO_PW = "EtchDemo2026!";

async function ensurePm(email, name) {
  const existing = await rest(`users?email=eq.${email}&select=id`);
  if (existing.length) return existing[0].id;
  const res = await fetch(`${URL}/auth/v1/admin/users`, {
    method: "POST", headers: H,
    body: JSON.stringify({ email, password: DEMO_PW, email_confirm: true, user_metadata: { name } }),
  });
  const body = await res.json();
  if (!body.id) throw new Error(`create pm ${email}: ${JSON.stringify(body).slice(0,200)}`);
  await rest(`users?id=eq.${body.id}`, { method: "PATCH", body: JSON.stringify({ name, role: "project_manager" }) });
  return body.id;
}

console.log("ensuring demo PMs…");
const JENNA = (await rest(`users?email=eq.jenna@etchoutdoor.com&select=id`))[0]?.id;
if (!JENNA) throw new Error("jenna account missing");
const MARCUS = await ensurePm(DEMO_PMS[0].email, DEMO_PMS[0].name);
const DANA = await ensurePm(DEMO_PMS[1].email, DEMO_PMS[1].name);
const PMS = [JENNA, MARCUS, DANA];
console.log("PMs:", { JENNA: JENNA.slice(0,8), MARCUS: MARCUS.slice(0,8), DANA: DANA.slice(0,8) });

// --- 2. create NEW "TEST ·" properties distributed across the 3 PMs ---
const BASE = [
  ["Stonebridge Country Club","1401 Stonebridge Dr","West Des Moines","50266"],
  ["Aspen Grove Apartments","5210 NE Aspen Grove Ln","Altoona","50009"],
  ["Cobblestone HOA","6815 NW Cobblestone Dr","Johnston","50131"],
  ["Valley West Office Park","3500 Westown Pkwy","West Des Moines","50266"],
  ["Birchwood Senior Living","2705 86th St","Urbandale","50322"],
  ["Prairie Meadows Plaza","1305 SW Vintage Pkwy","Ankeny","50023"],
  ["Hawthorn Business Center","4400 114th St","Urbandale","50322"],
  ["Crestview Townhomes","7300 Crestview Ct","Clive","50325"],
  ["Maplewood Medical","1825 SE Delaware Ave","Ankeny","50021"],
  ["Riverside Commons","316 Court Ave","Des Moines","50309"],
  ["Oakmont Retail Center","2150 E 1st St","Grimes","50111"],
  ["Sycamore Ridge HOA","3450 Easter Lake Dr","Des Moines","50320"],
  ["Ironwood Office Commons","2829 Westown Pkwy","West Des Moines","50266"],
  ["Cedar Falls Church Campus","9000 NW 62nd Ave","Johnston","50131"],
  ["Summit Pointe Villas","880 S 51st St","West Des Moines","50265"],
  ["Highland Park Estates","4112 Foster Dr","Des Moines","50312"],
  ["Brookstone Apartments","1250 NW Prairie Lakes Dr","Ankeny","50023"],
  ["Westfield Event Center","505 5th Ave","Des Moines","50309"],
  ["Quail Run Townhomes","7300 Fox Hollow Ct","Clive","50325"],
  ["Lakeshore Corporate","1080 Jordan Creek Pkwy","West Des Moines","50266"],
  ["Heritage Oaks HOA","2200 Cedar Ridge Pkwy","Urbandale","50322"],
  ["Copper Creek Plaza","901 Sunset Blvd","Ankeny","50023"],
  ["Tallgrass Medical Plaza","6600 Mills Civic Pkwy","West Des Moines","50266"],
  ["Eastgate Retail","2900 E University Ave","Des Moines","50317"],
];
const OWNERS = ["Marcia Hollenbeck","Stu Pemberton","Renata Vos","Dewayne Slagle","Dr. Anjali Rao","Patti Kruckenberg","Grant Okafor","Lorraine Bidwell","Cal Brandsma","Sofia Terronez","Hank Vandermeer","Glenn Soderquist"];

const propRows = BASE.map(([name, addr, city, zip], i) => ({
  name: `TEST · ${name}`,
  address_line_1: addr, address_line_2: null, city, state: "IA", postal_code: zip,
  owner_contact_name: pick(OWNERS, i),
  owner_contact_email: `contact${i}@example.com`,
  owner_contact_phone: `515-555-0${String(100 + i).padStart(3,"0")}`,
  external_source: "manual",
  assigned_pm_user_id: PMS[i % 3],
  created_at: iso(2026, 4, 18 + (i % 10), 14, 0),
}));
const props = await insert("properties", propRows);
console.log(`created ${props.length} TEST properties`);

const PHOTO_IDS = [10,11,12,13,14,15,16,28,29,33,37,46,49,55,76,88,110,124,133,152,164,184];
const CATS = ["looks_good","looks_good","needs_improvement","upsell","other"];
const REC_TYPES = [
  { title: "Landscape lighting at the entry", lo: 2200, hi: 4800, desc: "Low-voltage uplighting on the entry trees and monument sign to extend curb appeal into the evening." },
  { title: "Drip irrigation conversion", lo: 1400, hi: 2900, desc: "Convert the entry planters to drip to cut water use and improve plant health through summer." },
  { title: "Bed expansion at the front corner", lo: 1200, hi: 3600, desc: "Expand and re-edge the entry bed for a fuller, more designed first impression." },
  { title: "Seasonal color program", lo: 900, hi: 2200, desc: "Quarterly annual color rotation at the main entrance and monument." },
  { title: "Paver patio extension", lo: 5200, hi: 11800, desc: "Extend the rear patio to activate the outdoor space for residents and guests." },
  { title: "Mulch + soil refresh", lo: 800, hi: 1900, desc: "Full mulch top-dress and soil amendment across the front beds." },
];
const REC_STATUS = ["suggested","suggested","reviewed","quoted","quoted","won","won","lost"];

function copyJson(name, owner, monthLabel, recTitles) {
  return {
    executive_summary: `${name} is presenting well this ${monthLabel.split(" ")[0]}, with healthy turf at the entrance and a few focused opportunities detailed below.`,
    overall_condition: "Good",
    looks_good: { heading: "What's Looking Great", body: "Entrance turf is thick and well-established and the bed edges are crisp from this rotation. Irrigation checked out across all zones." },
    improvements: { heading: "Opportunities for Improvement", body: "A few areas need attention: thin turf along the east edge and some mulch washout after recent storms.", action_items: ["Aerate and overseed the thin turf panel","Top-dress mulch on the affected beds","Targeted weed treatment pass"] },
    enhancements: { heading: "Enhancement Recommendations", body: "Opportunities that would elevate the property further this season.", recommendations: recTitles.map((t) => ({ title: t.title, description: t.desc, benefit: "Improves curb appeal and property value." })) },
    highlight_bullets: ["Entrance turf thick and healthy","All irrigation zones functioning","Bed edges freshly detailed"],
    observation_bullets: ["East turf strip needs aeration","Mulch washout on north bed"],
    recommended_next_step: `Approve the ${recTitles[0]?.title ?? "fall aeration"} to keep ${name} ahead of the season.`,
    additional_opportunities: ["Seasonal color upgrade","Entry corner planting"],
    photo_captions: {},
    email_body: `Hi ${owner.split(" ")[0]},\n\nYour ${monthLabel} site audit for ${name} is attached.\n\nBest,\nEtch Outdoor Living`,
  };
}
function juneStatus(i) {
  if (i % 3 === 0) return "sent";
  if (i % 3 === 1) return (i % 2 ? "approved" : "generated");
  return "draft";
}

let recCount = 0, photoCount = 0, visitCount = 0, reportCount = 0, recIdx = 0;
for (let i = 0; i < props.length; i++) {
  const p = props[i];
  const pmId = p.assigned_pm_user_id;
  await rest(`properties?id=eq.${p.id}`, { method: "PATCH", body: JSON.stringify({
    cover_photo_url: `https://picsum.photos/id/${pick(PHOTO_IDS, i)}/1200/675`,
  }) });

  if (i % 2 === 0) {
    const day = rint(2, 24, i);
    const [a] = await insert("audits", [{
      property_id: p.id, pm_user_id: pmId, audit_month: "2026-05-01", status: "sent",
      template: pick(["standard","quarterly","minimal"], i),
      created_at: iso(2026,5,day,13,0), started_at: iso(2026,5,day,13,0),
      submitted_at: iso(2026,5,day,15,10), approved_at: iso(2026,5,day+1,9,30), sent_at: iso(2026,5,day+1,10,15),
      updated_at: iso(2026,5,day+1,10,15),
    }]);
    await insert("audit_notes", [{ audit_id: a.id, raw_text: "May walk-through — solid month overall." }]);
    const recT = [pick(REC_TYPES, i)];
    const [r] = await insert("reports", [{
      audit_id: a.id, version: 1, title: `${p.name} — May 2026 Site Audit`,
      generated_copy_json: copyJson(p.name, p.owner_contact_name, "May 2026", recT),
      approved_by_user_id: pmId, approved_at: iso(2026,5,day+1,9,30), sent_at: iso(2026,5,day+1,10,15),
      created_at: iso(2026,5,day,15,10),
    }]);
    reportCount++;
    await insert("email_events", [{ report_id: r.id, audit_id: a.id, recipient_email: p.owner_contact_email, subject: `${p.name} — May 2026 Site Audit`, status: "sent", created_at: iso(2026,5,day+1,10,15) }]);
  }

  const status = juneStatus(i);
  const day = rint(2, 14, i);
  const generated = ["generated","approved","sent"].includes(status);
  const [a] = await insert("audits", [{
    property_id: p.id, pm_user_id: pmId, audit_month: "2026-06-01", status,
    template: pick(["standard","quarterly","minimal"], i + 1),
    created_at: iso(2026,6,day,13,0), started_at: iso(2026,6,day,13,0),
    submitted_at: generated ? iso(2026,6,day,15,20) : null,
    approved_at: ["approved","sent"].includes(status) ? iso(2026,6,day,16,0) : null,
    sent_at: status === "sent" ? iso(2026,6,day,16,30) : null,
    updated_at: iso(2026,6,day,16,30),
  }]);
  await insert("audit_notes", [{ audit_id: a.id, raw_text: "Walked the full frontage. Owner asked about lighting and a patio extension.", transcript: i % 3 === 0 ? "Quick voice note — turf looks great, flagging the east strip again." : null }]);

  if (generated || status === "draft") {
    const n = 3 + (i % 3);
    const photos = [];
    for (let k = 0; k < n; k++) {
      photos.push({ audit_id: a.id, storage_path: `demo/${crypto.randomUUID()}.jpg`, storage_url: `https://picsum.photos/id/${pick(PHOTO_IDS, photoCount)}/1200/900`, category: CATS[photoCount % CATS.length], sort_order: k, created_at: iso(2026,6,day,13,k+1) });
      photoCount++;
    }
    await insert("audit_photos", photos);
  }

  if (generated) {
    const recT = REC_TYPES.slice(i % 3, (i % 3) + 1 + (i % 2));
    const [r] = await insert("reports", [{
      audit_id: a.id, version: 1, title: `${p.name} — June 2026 Site Audit`,
      generated_copy_json: copyJson(p.name, p.owner_contact_name, "June 2026", recT),
      approved_by_user_id: ["approved","sent"].includes(status) ? pmId : null,
      approved_at: ["approved","sent"].includes(status) ? iso(2026,6,day,16,0) : null,
      sent_at: status === "sent" ? iso(2026,6,day,16,30) : null,
      created_at: iso(2026,6,day,15,20),
    }]);
    reportCount++;
    if (status === "sent") await insert("email_events", [{ report_id: r.id, audit_id: a.id, recipient_email: p.owner_contact_email, subject: `${p.name} — June 2026 Site Audit`, status: "sent", created_at: iso(2026,6,day,16,30) }]);
    const recs = recT.map((t) => {
      const st = pick(REC_STATUS, recIdx); const val = rint(t.lo, t.hi, recIdx); recIdx++;
      return { audit_id: a.id, property_id: p.id, category: "enhancement", description: `${t.title}: ${t.desc}`, estimated_value: val, status: st, priority: pick(["medium","high","low"], recIdx) };
    });
    await insert("recommendations", recs);
    recCount += recs.length;
  }

  const nv = 1 + (i % 2);
  const visits = [];
  for (let v = 0; v < nv; v++) {
    const mins = rint(6, 28, i + v); const vd = rint(2, 26, i + v * 3);
    visits.push({ property_id: p.id, user_id: pmId, started_at: iso(2026,6,vd,10+v,0), ended_at: iso(2026,6,vd,10+v,mins), talked_to_owner: (i+v)%3===0, notes: (i+v)%3===0 ? "Talked with the owner — wants pricing on the lighting package." : null });
    visitCount++;
  }
  await insert("property_visits", visits);
}

// a few scheduled upcoming audits on TEST To-Do properties
const todoTargets = props.filter((_, i) => juneStatus(i) === "draft").slice(0, 4);
for (let i = 0; i < todoTargets.length; i++) {
  await rest(`properties?id=eq.${todoTargets[i].id}`, { method: "PATCH", body: JSON.stringify({
    next_audit_on: `2026-06-${String(16 + i).padStart(2,"0")}`,
    next_audit_note: pick(["Owner hosting an event this weekend","New planting install to inspect","Client requested a walk-through","Irrigation audit follow-up"], i),
  }) });
}

console.log(`DONE — props:${props.length} reports:${reportCount} recs:${recCount} photos:${photoCount} visits:${visitCount} scheduled:${todoTargets.length}`);
