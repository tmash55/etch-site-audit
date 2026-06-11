import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const p = await b.newPage();
for (const url of ["https://refero.design/mcp"]) {
  await p.goto(url, { waitUntil: "networkidle2", timeout: 45000 });
  const text = await p.evaluate(() => document.body.innerText);
  console.log(`=== ${url}\n${text.slice(0, 3500)}`);
}
await b.close();
