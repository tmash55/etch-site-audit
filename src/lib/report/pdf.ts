import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium-min";

// chromium-min ships no binary: the Chromium pack is downloaded to /tmp on
// first use (per warm instance), which sidesteps bundler/file-tracing issues
// with the full @sparticuz/chromium package on Vercel.
const CHROMIUM_PACK_URL =
  process.env.CHROMIUM_PACK_URL ??
  "https://github.com/Sparticuz/chromium/releases/download/v149.0.0/chromium-v149.0.0-pack.x64.tar";

/**
 * Renders HTML to a Letter-size PDF. Uses local Chrome in development
 * (CHROME_EXECUTABLE_PATH) and @sparticuz/chromium-min on Vercel.
 */
export async function renderPdf(html: string): Promise<Buffer> {
  const localChrome = process.env.CHROME_EXECUTABLE_PATH;

  const browser = localChrome
    ? await puppeteer.launch({
        executablePath: localChrome,
        headless: true,
      })
    : await puppeteer.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(CHROMIUM_PACK_URL),
        headless: true,
      });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 45000 });
    // Wait for web fonts and all report photos before printing.
    await page.evaluate(() =>
      Promise.all([
        document.fonts.ready,
        ...Array.from(document.images)
          .filter((img) => !img.complete)
          .map(
            (img) =>
              new Promise((resolve) => {
                img.onload = img.onerror = resolve;
              })
          ),
      ])
    );
    const pdf = await page.pdf({
      format: "letter",
      printBackground: true,
      preferCSSPageSize: false,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
