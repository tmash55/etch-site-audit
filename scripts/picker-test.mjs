import puppeteer from "puppeteer-core";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.setDefaultTimeout(60000);
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([page.waitForNavigation({waitUntil:"networkidle2"}), page.click('button[type="submit"]')]);
// open the first property with no current-month audit
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.evaluate(() => {
    const link = [...document.querySelectorAll('a[href^="/properties/"]')].find(
      (a) => a.textContent.includes("Not Started")
    );
    link.click();
  }),
]);
await page.screenshot({ path: "/tmp/mobile-picker.png" });
// choose quarterly + start
await page.click('input[name="template"][value="quarterly"]');
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.includes("Start")).click()),
]);
console.log("audit url:", page.url());
await browser.close();
