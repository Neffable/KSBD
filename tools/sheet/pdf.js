// Print every .html in a folder to PDF, and report anything that doesn't fit.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
(async () => {
  const dir = path.resolve(process.argv[2]);
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.emulateMedia({ media: "print" });
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".html"))) {
    await page.goto("file://" + path.join(dir, f));
    await page.evaluate(() => document.fonts.ready);
    const bad = await page.evaluate(() => {
      const out = [];
      for (const e of document.querySelectorAll(".page, .page *")) {
        if (e.matches(".fill, hr")) continue;
        if (e.closest(".ink")) { if (e.parentElement.matches(".line") && e.scrollWidth > e.parentElement.clientWidth + 1) out.push("ink: " + e.textContent); continue; }
        if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth || e.scrollHeight > e.clientHeight + 3 && e.clientHeight && getComputedStyle(e).display !== "inline")
          out.push(`${e.tagName}.${e.className} ${e.scrollWidth - e.clientWidth}x${e.scrollHeight - e.clientHeight} ${e.textContent.trim().slice(0, 40)}`);
      }
      const c = document.querySelector(".card .fill");
      if (c) out.push("card writing area mm: " + (c.clientHeight / 3.7795).toFixed(1));
      return out;
    });
    await page.pdf({ path: path.join(dir, f.replace(".html", ".pdf")), preferCSSPageSize: true, printBackground: true });
    // A picture of each page, for the site
    await page.setViewportSize({ width: 800, height: 1100 });
    const pages = await page.locator(".page").all();
    for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: path.join(dir, f.replace(".html", `-${i + 1}.png`)) });
    console.log(f, bad.length ? "\n  " + bad.join("\n  ") : "fits");
  }
  await browser.close();
})();
