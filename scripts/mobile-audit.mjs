// Mobile viewport audit: loads each screen at iPhone 13 size, reports
// horizontal overflow + offenders, checks fixed bars, takes screenshots.
// Run: node scripts/mobile-audit.mjs [base-url]
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3000";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const AUDIT_ID =
  process.env.AUDIT_ID || "9485b3cd-87a4-4a4e-8a41-1710aa95f7e8";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.setUserAgent(
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
);
page.setDefaultTimeout(60_000);

// login first — retry once if the post-submit navigation is slow, and fall
// back to loading the dashboard directly if the session cookie already landed.
const EMAIL = process.env.AUDIT_EMAIL || "marcus@etchoutdoor.com";
const PASSWORD = process.env.AUDIT_PASSWORD || "EtchDemo2026!";
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', EMAIL);
await page.type('input[type="password"]', PASSWORD);
try {
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30_000 }),
    page.click('button[type="submit"]'),
  ]);
} catch {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
}

// Find a property link; retry a couple times in case the dashboard is slow.
let propertyHref = null;
for (let i = 0; i < 3 && !propertyHref; i++) {
  propertyHref = await page
    .$eval('a[href^="/properties/"]', (a) => a.getAttribute("href"))
    .catch(() => null);
  if (!propertyHref) {
    await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 600));
  }
}
if (!propertyHref) {
  console.error(
    `No property link found for ${EMAIL}. Set AUDIT_EMAIL to an account with properties.`
  );
  await browser.close();
  process.exit(1);
}

const screens = [
  ["login", "/login"],
  ["dashboard", "/"],
  ["property", propertyHref],
  ["capture", `/audits/${AUDIT_ID}`],
  ["prepare", `/audits/${AUDIT_ID}/prepare`],
  ["review", `/audits/${AUDIT_ID}/review`],
  ["import", "/import"],
];

for (const [name, path] of screens) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 800));

  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const docW = document.documentElement.scrollWidth;
    const offenders = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        offenders.push(
          `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 4).join(".")} [L${Math.round(r.left)} R${Math.round(r.right)} W${Math.round(r.width)}]`
        );
      }
    }
    // fixed/sticky bottom bars: are their buttons inside the viewport?
    const fixedInfo = [...document.querySelectorAll("div")]
      .filter((el) => getComputedStyle(el).position === "fixed")
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `fixed bar: top=${Math.round(r.top)} bottom=${Math.round(r.bottom)} h=${Math.round(r.height)} (viewport h=${window.innerHeight})`;
      });
    return { vw, docW, overflow: docW > vw, offenders: offenders.slice(0, 12), fixedInfo };
  });

  console.log(`\n=== ${name} (${path})`);
  console.log(
    `  scrollWidth ${report.docW} vs viewport ${report.vw} → ${report.overflow ? "❌ HORIZONTAL OVERFLOW" : "ok"}`
  );
  report.offenders.forEach((o) => console.log(`  offender: ${o}`));
  report.fixedInfo.forEach((f) => console.log(`  ${f}`));

  await page.screenshot({ path: `/tmp/mobile-${name}.png`, fullPage: false });
  // also capture the bottom of the page where action bars live
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: `/tmp/mobile-${name}-bottom.png`, fullPage: false });
}

await browser.close();
console.log("\nscreenshots in /tmp/mobile-*.png");
