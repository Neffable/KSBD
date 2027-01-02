// Checks the phone navigation: the bottom bar, the full-screen page lists and
// the "On this page" list (docs/assets/site-nav.js), then the cards the rules are
// laid out in on a phone (hooks/discipline_page.py, hooks/rule_cards.py).
//
//   mkdocs build -d /tmp/site && python3 -m http.server 8123 -d /tmp/site &
//   node tools/site-nav/test.js [http://localhost:8123]
const { chromium } = require("playwright");
const base = process.argv[2] || "http://localhost:8123";
let failed = 0;
function ok(cond, what) { if (!cond) failed++; console.log((cond ? "ok   " : "FAIL ") + what); }

(async () => {
  const browser = await chromium.launch();
  async function at(url, viewport = { width: 393, height: 780 }) {
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: viewport.width < 1000 });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => ok(false, url + " script error: " + e.message));
    await p.goto(base + url, { waitUntil: "load" });
    p.listed = () => p.evaluate(() => { const l = document.querySelector("#kx-sheet:not([hidden]) [data-list]:not([hidden])"); return l && l.dataset.list; });
    p.tab = (name) => p.locator("#kx-bar > *", { hasText: name }).click();
    p.away = () => p.evaluate(() => document.querySelector("#kx-bar").getBoundingClientRect().top >= innerHeight);
    return p;
  }

  let p = await at("/lore/history/");
  ok(!(await p.locator(".md-sidebar--primary").isVisible()), "no slide-out drawer on phones");
  await p.tab("Lore"); ok((await p.listed()) === "lore", "Lore opens its list");
  await p.tab("Rules"); ok((await p.listed()) === "rules", "Rules replaces it");
  await p.tab("Rules"); await p.waitForTimeout(300); ok((await p.listed()) === null, "tapping it again closes it");
  ok(new URL(p.url()).pathname === "/lore/history/", "and stays on the page");
  await p.tab("Lore");
  await p.locator('#kx-sheet [data-list="lore"] a', { hasText: "Characters" }).click();
  const sub = await p.listed(); ok(/^lore-/.test(sub), "a group opens its own list");
  await p.goBack(); ok((await p.listed()) === "lore", "Back goes up a list");
  await p.goBack(); ok((await p.listed()) === null, "Back again closes it");
  await p.tab("Lore"); await p.locator('#kx-sheet [data-list="lore"] a', { hasText: "Characters" }).click();
  await p.locator('#kx-sheet [data-list]:not([hidden]) [data-back]').click(); await p.waitForTimeout(300); ok((await p.listed()) === "lore", "the back arrow goes up");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300); ok((await p.listed()) === null, "Escape closes it");
  ok(!(await p.evaluate(() => document.querySelector(".md-container").inert)), "the page works again after closing");
  await p.tab("Lore"); await p.locator('#kx-sheet [data-list="lore"] a', { hasText: /^\s*The Wheel\s*$/ }).click(); await p.waitForURL("**/lore/wheel/");
  ok(true, "a page in the list opens");
  await p.goBack({ waitUntil: "load" }); await p.waitForTimeout(300); ok((await p.listed()) === "lore", "Back from it returns to the list");
  await p.tab("Search"); await p.waitForTimeout(400);
  ok((await p.listed()) === null && await p.locator(".md-search__input").isVisible(), "Search closes the list and opens search");
  ok(!(await p.locator("#kx-bar").isVisible()), "the bar is out of search's way");

  p = await at("/rules/combat/");
  await p.locator(".kx-tocbtn").click(); ok((await p.listed()) === "toc", "On this page opens");
  await p.locator('[data-list="toc"] a', { hasText: /^\s*Statuses\s*$/ }).click(); await p.waitForTimeout(500);
  const top = await p.evaluate(() => document.getElementById(location.hash.slice(1)).getBoundingClientRect().top);
  ok((await p.listed()) === null && top >= 0 && top < 200, "and jumps to the heading (" + Math.round(top) + "px)");
  await p.evaluate(() => scrollTo(0, 900)); await p.waitForTimeout(100);
  await p.evaluate(() => scrollTo(0, 1300)); await p.waitForTimeout(450); ok(await p.away(), "the bar hides scrolling down");
  await p.evaluate(() => scrollTo(0, 1200)); await p.waitForTimeout(450); ok(!(await p.away()), "and returns scrolling up");
  await p.evaluate(() => scrollTo(0, 1e6)); await p.waitForTimeout(450); ok(!(await p.away()), "and shows at the end of the page");
  await p.tab("Lore"); await p.setViewportSize({ width: 1300, height: 800 }); await p.waitForTimeout(400);
  ok((await p.listed()) === null && !(await p.evaluate(() => document.querySelector(".md-container").inert)), "a list closes when the window grows to computer width");

  p = await at("/lore/history/", { width: 1400, height: 850 });
  ok(await p.locator(".md-sidebar--primary").isVisible() && !(await p.locator("#kx-bar").isVisible()) && !(await p.locator(".kx-tocbtn").isVisible()), "computers keep the sidebar and get no bar");
  await p.evaluate(() => scrollTo(0, 1500)); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const r = document.querySelector(".kx-appbtn").getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.right <= innerWidth; }), "computers keep Open the app in the header, scrolled down too");
  await p.locator(".kx-appbtn").click(); await p.waitForURL("**/app/"); ok(true, "and it opens the app");
  for (const [w, hh] of [[1400, 850], [1220, 700], [393, 780], [320, 568]]) {
    p = await at("/", { width: w, height: hh });
    ok(await p.evaluate(() => { const b = document.querySelector(".kx-hero-app").getBoundingClientRect(); const bar = document.querySelector("#kx-bar").getBoundingClientRect(); return b.bottom <= (bar.height ? bar.top : innerHeight) && document.documentElement.scrollWidth <= innerWidth; }), `Open the app is on the home page's first screen at ${w}x${hh}`);
  }

  // every page reachable from the old drawer is in a list, and the links resolve
  p = await at("/");
  const missing = await p.evaluate(() => {
    const has = new Set([...document.querySelectorAll("#kx-sheet a, #kx-bar a")].map((a) => a.href));
    return [...document.querySelectorAll(".md-nav--primary a.md-nav__link")].map((a) => a.href.split("#")[0]).filter((h) => !has.has(h));
  });
  ok(missing.length === 0, "every page in the site's navigation is in a list " + missing.join(" "));
  await p.tab("Play"); await p.waitForURL("**/app/"); ok(true, "Play opens the app");

  for (const [url, w] of [["/", 320], ["/rules/styles/", 393], ["/404.html", 393], ["/lore/history/", 820]]) {
    p = await at(url, { width: w, height: 780 });
    for (const t of ["Lore", "Rules"]) {
      await p.tab(t);
      ok(await p.evaluate(() => { const b = document.querySelector("#kx-sheet [data-list]:not([hidden]) .kx-sheet__body"); return b && b.scrollWidth <= b.clientWidth; }), `${url} at ${w}px: ${t} fits`);
    }
  }
  // our own working pages (draft_docs in mkdocs.yml) aren't published, linked or searchable
  p = await at("/rules/");
  for (const u of ["/dev/", "/dev/icon/", "/rules/to-do/"]) ok((await p.request.get(base + u)).status() === 404, u + " isn't on the site");
  ok((await p.locator('a[href*="/dev/"], a[href*="to-do"]').count()) === 0, "and nothing in the menus or on Rules links to them");
  const found = (await (await p.request.get(base + "/search/search_index.json")).json()).docs.filter((d) => /^(dev\/|rules\/to-do)/.test(d.location));
  ok(found.length === 0, "and search can't find them");
  // cards and tiles
  p = await at("/rules/disciplines/#duellist");
  ok(await p.evaluate(() => { const r = document.getElementById("duellist").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }), "an old link to a Discipline lands on its tile");
  ok((await p.locator(".kx-disc").count()) === 16, "there's a tile for all sixteen");
  await p.locator("#duellist").click(); await p.waitForURL("**/disciplines/duellist/");
  ok((await p.locator("h1").count()) === 1 && (await p.locator(".kx-part").count()) >= 3 && (await p.locator(".kx-abil").count()) >= 8, "it opens the Discipline's page, with its parts and abilities");
  p = await at("/lore/");
  await p.locator(".kx-pages .kx-tile").first().click({ position: { x: 20, y: 20 } }); await p.waitForURL("**/lore/cosmology/"); ok(true, "a tile's picture opens its page");
  const cut = () => p.evaluate(() => [...document.querySelectorAll("article table")].filter((t) => { for (let e = t; e.tagName !== "ARTICLE"; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 2) return true; }).length);
  p = await at("/rules/relic-catalogue/"); ok((await cut()) === 0 && (await p.locator(".kx-node").count()) > 150, "relic powers are cards, with nothing cut off");
  p = await at("/rules/origins/"); ok((await cut()) === 0, "a wide table of words fits a phone");
  p = await at("/rules/compendium/legends/");
  ok(await p.evaluate(() => { const f = [...document.querySelectorAll(".kx-foe")]; return f.length >= 25 && f.every((x) => x.querySelectorAll(".kx-foe__stat").length >= 6 && x.querySelector("h3[id]")); }), "every named character has a boxed stat block");
  p = await at("/rules/play/"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById("ksbd-play").getBoundingClientRect().top < innerHeight), "the game is on the first screen of Play a fight");

  await browser.close();
  console.log(failed ? failed + " failed" : "all passed");
  process.exit(failed ? 1 : 0);
})();
