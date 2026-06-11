// Resume the e2e from the review page of an existing audit: approve & send.
// Run: node scripts/e2e-resume.mjs <auditId> [base-url]
import puppeteer from "puppeteer-core";
import fs from "node:fs";

const auditId = process.argv[2];
const BASE = process.argv[3] || "https://etch-site-audit.vercel.app";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const log = (m) => console.log(`[e2e] ${m}`);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(120_000);
await page.setViewport({ width: 390, height: 844 });
page.on("dialog", (d) => d.accept());

try {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type('input[type="email"]', "pm@etchoutdoor.com");
  await page.type('input[type="password"]', "EtchDemo2026!");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('button[type="submit"]'),
  ]);
  log("logged in");

  await page.goto(`${BASE}/audits/${auditId}/review`, { waitUntil: "networkidle2" });
  await page.waitForFunction(() =>
    document.body.innerText.toLowerCase().includes("executive summary")
  );
  log("review page loaded");

  await page.evaluate(() => {
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent.includes("Approve & Send") || b.textContent.includes("Resend"))
      .click();
  });
  await page.waitForFunction(
    () => document.body.innerText.includes("Report approved"),
    { timeout: 300_000 }
  );
  log("approved & sent (stubbed)");

  const pdfUrl = await page.$eval('a[href*="report-pdfs"]', (a) => a.href);
  const res = await fetch(pdfUrl);
  const bytes = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync("/tmp/etch-e2e-report.pdf", bytes);
  log(`PDF: ${res.status} ${res.headers.get("content-type")} ${(bytes.length / 1024).toFixed(0)}KB`);
  log(`PDF URL: ${pdfUrl}`);
  console.log("\nE2E RESUME PASSED");
} catch (e) {
  console.error("\nE2E RESUME FAILED:", e.message);
  await page.screenshot({ path: "/tmp/etch-e2e-failure.png", fullPage: true });
  console.error("screenshot: /tmp/etch-e2e-failure.png — at", page.url());
  process.exitCode = 1;
} finally {
  await browser.close();
}
