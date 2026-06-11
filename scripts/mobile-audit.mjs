// Mobile viewport audit: loads each screen at iPhone 13 size, reports
// horizontal overflow + offenders, checks fixed bars, takes screenshots.
// Run: node scripts/mobile-audit.mjs [base-url]
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3000";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const AUDIT_ID = "9ffa717e-7f52-4017-85bd-980d83baed30";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.setUserAgent(
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
);
page.setDefaultTimeout(60_000);

// login first
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);

const propertyHref = await page.$eval('a[href^="/properties/"]', (a) =>
  a.getAttribute("href")
);

const screens = [
  ["login", "/login"],
  ["dashboard", "/"],
  ["property", propertyHref],
  ["capture", `/audits/${AUDIT_ID}`],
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
