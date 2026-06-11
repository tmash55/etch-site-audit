// Verifies the signup page (team-code gate) and manual property add/edit.
// Run: node scripts/signup-property-test.mjs [base-url]
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:3000";
const CHROME =
  process.env.CHROME_EXECUTABLE_PATH ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
page.setDefaultTimeout(60_000);

const text = () => page.evaluate(() => document.body.innerText);

// 1. Login page links to signup
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
if (!(await text()).includes("Create an account")) throw new Error("no signup link on login");
console.log("✓ login page shows Create an account link");

// 2. Signup page — wrong team code rejected
await page.goto(`${BASE}/signup`, { waitUntil: "networkidle2" });
await page.type('input[name="name"]', "UI Test");
await page.type('input[name="email"]', `ui-test-${Date.now()}@example.com`);
await page.type('input[name="password"]', "TestPass2026!");
await page.type('input[name="code"]', "WRONGCODE");
await page.click('button[type="submit"]');
await page.waitForFunction(() =>
  document.body.innerText.includes("team code isn't right")
);
console.log("✓ wrong team code rejected");
await page.screenshot({ path: "/tmp/ui-signup.png" });

// 3. Sign in as PM and add a property
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "pm@etchoutdoor.com");
await page.type('input[type="password"]', "EtchDemo2026!");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);

await page.goto(`${BASE}/properties/new`, { waitUntil: "networkidle2" });
await page.type('input[name="name"]', "UI Test Property (auto)");
await page.type('input[name="address_line_1"]', "123 Test Ln");
await page.type('input[name="city"]', "Des Moines");
await page.type('input[name="postal_code"]', "50309");
await page.type('input[name="owner_contact_name"]', "Test Owner");
await page.type('input[name="owner_contact_email"]', "owner@example.com");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);
if (!page.url().includes("/properties/")) throw new Error("create did not redirect");
if (!(await text()).includes("UI Test Property (auto)")) throw new Error("property not shown");
const propertyUrl = page.url();
console.log(`✓ property created: ${propertyUrl}`);

// 4. Edit it — change the owner name
await page.goto(`${propertyUrl}/edit`, { waitUntil: "networkidle2" });
await page.screenshot({ path: "/tmp/ui-property-edit.png" });
const ownerInput = await page.$('input[name="owner_contact_name"]');
await ownerInput.click({ clickCount: 3 });
await ownerInput.type("Edited Owner");
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle2" }),
  page.click('button[type="submit"]'),
]);
if (!(await text()).includes("Edited Owner")) throw new Error("edit not reflected");
console.log("✓ property edited (owner name updated)");

// 5. Clean up: deactivate the test property so it leaves the dashboard
const propertyId = propertyUrl.split("/properties/")[1].split("/")[0];
const cleaned = await page.evaluate(async (id) => {
  // Reuse the app's supabase env via a direct REST call with the session token.
  const cookie = document.cookie.match(/sb-[^=]+-auth-token=([^;]+)/);
  if (!cookie) return "no-session-cookie";
  let token;
  try {
    const raw = decodeURIComponent(cookie[1]);
    const json = raw.startsWith("base64-") ? atob(raw.slice(7)) : raw;
    token = JSON.parse(json).access_token;
  } catch {
    return "token-parse-failed";
  }
  const url = "https://jxcpimnpqowmufxixkdb.supabase.co";
  const key = "sb_publishable_juccHhYUAjuGsDrxKmKAvg_F8r_IEOf";
  const res = await fetch(`${url}/rest/v1/properties?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ active: false }),
  });
  return res.ok ? "ok" : `failed-${res.status}`;
}, propertyId);
console.log(`cleanup (deactivate test property): ${cleaned}`);

await browser.close();
console.log("ALL CHECKS PASSED");
