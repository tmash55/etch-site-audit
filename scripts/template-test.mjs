// Renders the same audit through each report template and saves the PDFs.
// Run: SUPABASE_ACCESS_TOKEN=... node scripts/template-test.mjs [base-url]
import puppeteer from "puppeteer-core";
import fs from "node:fs";

const BASE = process.argv[2] || "http://localhost:3000";
const AUDIT_ID = "9ffa717e-7f52-4017-85bd-980d83baed30";
const REF = "jxcpimnpqowmufxixkdb";
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

async function setTemplate(template) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${REF}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: `update audits set template = '${template}' where id = '${AUDIT_ID}'`,
      }),
    }
  );
  if (!res.ok) throw new Error(`setTemplate failed: ${await res.text()}`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(120_000);

await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);
console.log("logged in");

for (const template of ["standard", "quarterly", "minimal"]) {
  await setTemplate(template);
  const result = await page.evaluate(async (auditId) => {
    const res = await fetch(`/api/audits/${auditId}/pdf`, { method: "POST" });
    return { status: res.status, body: await res.json() };
  }, AUDIT_ID);
  if (result.status !== 200) {
    console.error(`${template}: FAILED`, result.body);
    continue;
  }
  const pdfRes = await fetch(`${result.body.pdfUrl}?t=${template}`);
  const bytes = Buffer.from(await pdfRes.arrayBuffer());
  fs.writeFileSync(`/tmp/etch-${template}.pdf`, bytes);
  console.log(`${template}: ${(bytes.length / 1024).toFixed(0)}KB → /tmp/etch-${template}.pdf`);
}

await setTemplate("standard"); // restore
await browser.close();
console.log("done");
