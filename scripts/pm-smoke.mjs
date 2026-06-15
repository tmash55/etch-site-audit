// Smoke test for the PM-flow rework: logs in, visits the new screens, and
// reports console errors, failed requests, and key element presence.
// Run: node scripts/pm-smoke.mjs [base-url]
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3000";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const AUDIT_ID = "9485b3cd-87a4-4a4e-8a41-1710aa95f7e8"; // generated, has report

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`);
});
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) =>
  errors.push(`reqfail: ${r.url()} ${r.failure()?.errorText ?? ""}`)
);
page.on("response", (r) => {
  if (r.status() >= 500) errors.push(`http ${r.status()}: ${r.url()}`);
});

async function login() {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type('input[type="email"]', "marcus@etchoutdoor.com");
  await page.type('input[type="password"]', "EtchDemo2026!");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('button[type="submit"]'),
  ]);
}

async function visit(name, path, checks = []) {
  const before = errors.length;
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 700));
  const found = {};
  for (const [label, sel] of checks) {
    found[label] = await page.evaluate((s) => {
      if (s.startsWith("text:")) {
        const t = s.slice(5);
        return [...document.querySelectorAll("body *")].some(
          (el) => el.children.length === 0 && el.textContent?.includes(t)
        );
      }
      return !!document.querySelector(s);
    }, sel);
  }
  const newErrs = errors.slice(before);
  console.log(`\n=== ${name} (${path})`);
  for (const [k, v] of Object.entries(found)) console.log(`  ${v ? "✓" : "✗"} ${k}`);
  if (newErrs.length) newErrs.forEach((e) => console.log(`  ⚠ ${e}`));
  else console.log("  no errors");
}

await login();
await visit("dashboard", "/", [
  ["Next Up heading", "text:Next Up"],
  ["a property row link", 'a[href^="/properties/"]'],
]);

const propertyHref = await page.$eval('a[href^="/properties/"]', (a) =>
  a.getAttribute("href")
);
await visit("property hub", propertyHref, [
  ["tabs present", "text:Overview"],
  ["a primary action", 'a, button'],
]);
await visit("walk mode", `/audits/${AUDIT_ID}`, [
  ["capture rail (Finish)", "text:Finish Walkthrough"],
  ["camera rail button", "text:Camera"],
]);
await visit("prepare", `/audits/${AUDIT_ID}/prepare`, [
  ["readiness heading", "text:Readiness"],
  ["findings section", "text:Findings"],
  ["generate button", "text:Generate Report"],
]);
await visit("review", `/audits/${AUDIT_ID}/review`, [
  ["quick edit", "text:Quick edit"],
  ["advanced edit", "text:Advanced edit"],
  ["send button", "text:Approve & Send"],
]);

console.log(`\nTOTAL ERRORS: ${errors.length}`);
await browser.close();
