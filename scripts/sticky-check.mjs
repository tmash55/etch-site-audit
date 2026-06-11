import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.argv[2] || "http://localhost:3000";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.setDefaultTimeout(60000);
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([page.waitForNavigation({waitUntil:"networkidle2"}), page.click('button[type="submit"]')]);
await page.goto(`${BASE}/audits/9ffa717e-7f52-4017-85bd-980d83baed30`, { waitUntil: "networkidle2" });
await new Promise(r => setTimeout(r, 800));
// scroll to the middle of the page like the user's screenshot
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.5));
await new Promise(r => setTimeout(r, 400));
const info = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find(b => b.textContent.includes("Generate Report"));
  const bar = btn?.closest("div");
  const r = bar?.getBoundingClientRect();
  return {
    found: !!bar,
    rect: r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null,
    viewportH: window.innerHeight,
    position: bar ? getComputedStyle(bar).position : null,
    visible: r ? r.top < window.innerHeight && r.bottom > 0 : false,
  };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: "/tmp/sticky-check.png" });
await browser.close();
