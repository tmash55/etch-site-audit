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
    await page.emulateMediaType("print");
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

    // Keep each caption exactly as wide as its rendered photo. CSS
    // min-content cannot infer that width reliably for replaced elements and
    // can collapse captions into a one-character column in Chromium.
    await page.evaluate(() => {
      document.querySelectorAll<HTMLElement>(".photo-inner").forEach((wrapper) => {
        const image = wrapper.querySelector<HTMLImageElement>("img");
        if (!image) return;
        const width = image.getBoundingClientRect().width;
        if (width > 0) wrapper.style.width = `${width}px`;
      });
    });

    // The HTML builder paginates large logical blocks. This final fit pass
    // absorbs small differences in web-font and image metrics between local
    // Chrome and the production Chromium build. Pages that would require an
    // unreadably large reduction fail instead of silently clipping or drawing
    // through the footer.
    const overflowPages = await page.evaluate(() => {
      const failures: {
        page: number;
        requiredScale: number;
        neededPx: number;
        availablePx: number;
      }[] = [];

      document.querySelectorAll<HTMLElement>(".page").forEach((pageEl, index) => {
        const body = pageEl.querySelector<HTMLElement>(".page-body");
        const footer = pageEl.querySelector<HTMLElement>(".footer");
        if (!body || !footer) return;

        const available = footer.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
        const needed = body.scrollHeight;
        if (needed <= available) return;

        const scale = available / needed;
        if (scale < 0.82) {
          failures.push({
            page: index + 1,
            requiredScale: scale,
            neededPx: needed,
            availablePx: available,
          });
          return;
        }

        body.style.width = `${100 / scale}%`;
        body.style.transform = `scale(${scale})`;
      });

      return failures;
    });

    if (overflowPages.length) {
      const details = overflowPages
        .map(
          ({ page, requiredScale, neededPx, availablePx }) =>
            `${page} (${Math.round(requiredScale * 100)}%; ${neededPx}px needed, ${Math.round(availablePx)}px available)`
        )
        .join(", ");
      throw new Error(`PDF content exceeds the printable area on page(s): ${details}`);
    }

    const pdf = await page.pdf({
      format: "letter",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
