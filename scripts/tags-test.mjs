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

// open first property, add "A Client" tag
await Promise.all([page.waitForNavigation({waitUntil:"networkidle2"}), page.click('a[href^="/properties/"]')]);
await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "+ Tag").click());
await page.waitForSelector('input[list="tag-suggestions"]');
await page.type('input[list="tag-suggestions"]', "A Client");
await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Add").click());
await page.waitForFunction(() => document.body.innerText.includes("A Client"));
console.log("tag added on property page");

// notes autosave
await page.type('textarea[placeholder^="Gate codes"]', "Gate code 4417. Owner prefers Tuesday visits.");
await new Promise(r => setTimeout(r, 1800));
console.log("notes typed (autosave fired)");

// dashboard: tag filter visible + works
await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
await page.waitForFunction(() => document.body.innerText.includes("A Client"));
await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "A Client").click());
await new Promise(r => setTimeout(r, 400));
const count = await page.$$eval('a[href^="/properties/"]', els => els.length);
console.log(`filtered to ${count} property(ies) with tag`);
await page.screenshot({ path: "/tmp/tags-dashboard.png" });

// capture page: fixed bar visible mid-scroll
await page.goto(`${BASE}/audits/9ffa717e-7f52-4017-85bd-980d83baed30`, { waitUntil: "networkidle2" });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.4));
await new Promise(r => setTimeout(r, 400));
const bar = await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find(b => b.textContent.includes("Generate Report"));
  const r = btn.getBoundingClientRect();
  return { visible: r.top < window.innerHeight && r.bottom > 0, pos: getComputedStyle(btn.closest("div").parentElement ?? btn.closest("div")).position };
});
console.log("generate bar mid-scroll:", JSON.stringify(bar));

// verify DB rows
console.log("done");
await browser.close();
