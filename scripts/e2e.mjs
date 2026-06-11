/**
 * End-to-end smoke test: drives the deployed app through the full PM flow
 * with headless Chrome. Run: node scripts/e2e.mjs [base-url]
 */
import puppeteer from "puppeteer-core";
import fs from "node:fs";

const BASE = process.argv[2] || "https://etch-site-audit.vercel.app";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const log = (msg) => console.log(`[e2e] ${msg}`);

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(90_000);
page.setDefaultNavigationTimeout(90_000);
await page.setViewport({ width: 390, height: 844 }); // iPhone-ish
page.on("dialog", (d) => d.accept());

const clickByText = async (text) => {
  const clicked = await page.evaluate((t) => {
    const el = [...document.querySelectorAll("button, a")].find((e) =>
      e.textContent.trim().startsWith(t)
    );
    if (el) {
      el.click();
      return true;
    }
    return false;
  }, text);
  if (!clicked) throw new Error(`No clickable element starting with "${text}"`);
};

const waitForText = async (text, timeout = 90_000) => {
  // case-insensitive: CSS text-transform uppercases section labels in innerText
  await page.waitForFunction(
    (t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()),
    { timeout },
    text
  );
};

try {
  // --- generate three lawn-like test JPEGs via canvas ---
  await page.goto("about:blank");
  const specs = [
    { file: "/tmp/e2e-lawn-healthy.jpg", base: "#3a7d2c", accent: "#5aa83f" },
    { file: "/tmp/e2e-lawn-patchy.jpg", base: "#6b8c3a", accent: "#9c7a3c" },
    { file: "/tmp/e2e-mulch-bed.jpg", base: "#5b4226", accent: "#7a5a35" },
  ];
  for (const spec of specs) {
    const dataUrl = await page.evaluate(
      ({ base, accent }) => {
        const c = document.createElement("canvas");
        c.width = 1200;
        c.height = 900;
        const ctx = c.getContext("2d");
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 1200, 900);
        for (let i = 0; i < 4000; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? accent : base;
          ctx.globalAlpha = 0.3 + Math.random() * 0.5;
          ctx.fillRect(Math.random() * 1200, Math.random() * 900, 6, 14);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#bfd8f0";
        ctx.fillRect(0, 0, 1200, 140); // sky strip
        return c.toDataURL("image/jpeg", 0.9);
      },
      spec
    );
    fs.writeFileSync(spec.file, Buffer.from(dataUrl.split(",")[1], "base64"));
  }
  log("test images generated");

  // --- login ---
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
  await page.type('input[type="email"]', "pm@etchoutdoor.com");
  await page.type('input[type="password"]', "EtchDemo2026!");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    page.click('button[type="submit"]'),
  ]);
  if (page.url().includes("/login")) throw new Error("Login failed");
  log(`logged in → ${page.url()}`);
  await waitForText("reports sent");

  // --- open a To Do property (full start-to-send flow); fall back to first ---
  await page.waitForSelector('a[href^="/properties/"]');
  const target = await page.evaluate(() => {
    const links = [...document.querySelectorAll('a[href^="/properties/"]')];
    const todo = links.find((a) => a.innerText.includes("To Do"));
    const pick = todo ?? links[0];
    return {
      href: pick.getAttribute("href"),
      name: pick.querySelector("p")?.textContent ?? "",
    };
  });
  await page.goto(`${BASE}${target.href}`, { waitUntil: "networkidle2" });
  const propertyName = target.name;
  log(`opened property: ${propertyName}`);

  // --- start (or continue) this month's audit ---
  const hasStart = await page.evaluate(() =>
    [...document.querySelectorAll("button, a")].some((e) =>
      e.textContent.trim().startsWith("Start ")
    )
  );
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle2" }),
    clickByText(hasStart ? "Start " : "Continue Audit"),
  ]);
  if (!page.url().includes("/audits/")) throw new Error(`Expected audit page, got ${page.url()}`);
  log(`audit started → ${page.url()}`);

  // --- upload photos ---
  await page.waitForSelector('input[type="file"][multiple]', { timeout: 60_000 });
  const fileInput = await page.$('input[type="file"][multiple]');
  await fileInput.uploadFile(...specs.map((s) => s.file));
  await page.waitForFunction(
    () => document.querySelectorAll('img[alt="Audit photo"], .grid ~ div img').length >= 3 &&
      !document.body.innerText.includes("Uploading"),
    { timeout: 90_000 }
  );
  log("3 photos uploaded");

  // --- categorize: photo 1 Looks Good, 2 Needs Improvement, 3 Enhancement ---
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll("section div.overflow-hidden")];
    const pick = (card, label) =>
      [...card.querySelectorAll("button")]
        .find((b) => b.textContent.trim() === label)
        ?.click();
    pick(cards[0], "Looks Good");
    pick(cards[1], "Needs Improvement");
    pick(cards[2], "Enhancement");
  });
  await new Promise((r) => setTimeout(r, 2000));
  log("photos categorized");

  // --- typed notes ---
  await page.type(
    'textarea[placeholder^="Type additional notes"]',
    "Turf is thick and healthy across the front entrance and the irrigation heads are all functioning. The strip along the east parking lot has some thin, browning patches that need aeration and overseeding this fall. The mulch beds by the monument sign have faded and thinned out - this would be a great spot for a mulch refresh and maybe three or four ornamental grasses to frame the sign."
  );
  await new Promise((r) => setTimeout(r, 2500)); // debounce save
  log("notes saved");

  // --- generate report (Claude) ---
  await clickByText("Generate Report");
  await page.waitForFunction(
    () => window.location.pathname.endsWith("/review"),
    { timeout: 240_000 }
  );
  await waitForText("Executive Summary");
  log(`report generated → ${page.url()}`);

  const summary = await page.$eval("textarea", (el) => el.value);
  log(`executive summary: "${summary.slice(0, 140)}..."`);

  // --- approve & send (renders PDF, logs stubbed email) ---
  await clickByText("Approve & Send");
  await waitForText("Report approved", 300_000);
  log("approved & sent (stubbed)");

  const pdfUrl = await page.$eval('a[href*="report-pdfs"]', (a) => a.href);
  const pdfRes = await fetch(pdfUrl);
  const pdfBytes = (await pdfRes.arrayBuffer()).byteLength;
  log(`PDF: ${pdfRes.status} ${pdfRes.headers.get("content-type")} ${(pdfBytes / 1024).toFixed(0)}KB`);
  log(`PDF URL: ${pdfUrl}`);

  fs.writeFileSync("/tmp/etch-e2e-report.pdf", Buffer.from(await (await fetch(pdfUrl)).arrayBuffer()));
  log("PDF saved to /tmp/etch-e2e-report.pdf");

  console.log("\nE2E PASSED");
} catch (e) {
  console.error("\nE2E FAILED:", e.message);
  await page.screenshot({ path: "/tmp/etch-e2e-failure.png", fullPage: true });
  console.error("screenshot: /tmp/etch-e2e-failure.png — at", page.url());
  process.exitCode = 1;
} finally {
  await browser.close();
}
