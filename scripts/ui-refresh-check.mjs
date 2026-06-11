// Screenshots the redesigned dashboard / capture / review screens.
// Run: node scripts/ui-refresh-check.mjs [base-url]
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3001";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const AUDIT_ID = "9ffa717e-7f52-4017-85bd-980d83baed30";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.setDefaultTimeout(60_000);

await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);

const screens = [
  ["dashboard", "/"],
  ["capture", `/audits/${AUDIT_ID}`],
  ["review", `/audits/${AUDIT_ID}/review`],
];

for (const [name, path] of screens) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: `/tmp/ui-${name}.png` });
  console.log(`saved /tmp/ui-${name}.png (${page.url()})`);
}

await browser.close();
