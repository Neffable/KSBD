// Keeps the fight app's files on the device, so it opens at once on a slow connection and without one.
// It looks after the pages under /app/ and nothing else on the site, and never touches saved characters or fights.
//
// - A page: the newest if it comes within a second, or else the one kept here. A newer one is kept for the
//   next visit, once every file it opens with is here too, so a page never meets half of another version.
// - A file with ?v= in its address never changes, so the kept one is used for good.
// - Anything else (models, fonts, icons): the kept one, and a newer one is fetched for next time.
// - Music isn't kept: it's too big.
// Test: tools/play-fights/keep.js. To be rid of it all, publish a sw.js that deletes the cache and unregisters.
"use strict";
const NAME = "ksbd-app-1", WAIT = 1000, scope = new URL(self.registration.scope), site = new URL("../", scope).href;
const plain = url => { const u = new URL(url); u.search = u.hash = ""; return u.href; };

/** The site's own files a page opens with. Those it fetches later (rel="ksbd-...") are marked. */
function filesOf(html, page) {
  const out = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const at = /\b(?:src|href)="([^"]+)"/.exec(tag);
    if (!at || !/^<script|rel="(?:stylesheet|ksbd-)/.test(tag)) continue;
    const url = new URL(at[1].replace(/&amp;/g, "&"), page).href;
    if (url.startsWith(site)) out.push({ url, later: /rel="ksbd-/.test(tag) });
  }
  return out;
}

/** Keeps a page and its files. The page goes in last: if a file can't be had, the old page stays. */
async function keep(res, page) {
  const cache = await caches.open(NAME), html = await res.clone().text(), was = await cache.match(page);
  if (was && await was.text() === html) return;
  const files = filesOf(html, page), had = await cache.keys(), kept = new Set(had.map(r => plain(r.url)));
  await Promise.all(files.filter(f => !f.later || kept.has(plain(f.url))).map(async f => { if (!await cache.match(f.url)) await cache.add(f.url); }));
  await cache.put(page, res);
  // older versions of what any kept page uses
  const now = new Set(), paths = new Set();
  for (const r of await cache.keys()) {
    if (!r.url.endsWith("/")) continue;
    for (const f of filesOf(await (await cache.match(r)).text(), r.url)) { now.add(f.url); paths.add(plain(f.url)); }
  }
  await Promise.all(had.filter(r => paths.has(plain(r.url)) && !now.has(r.url)).map(r => cache.delete(r)));
}

async function page(ev) {
  const url = plain(ev.request.url), kept = await caches.match(url, { cacheName: NAME });
  const fresh = fetch(ev.request.url, { cache: "no-cache", redirect: "manual", credentials: "same-origin" });
  const good = r => r.ok && url.endsWith("/");
  ev.waitUntil(fresh.then(r => { if (good(r)) return keep(r.clone(), url); }).catch(() => {}));
  if (!kept) return fresh;
  const soon = fresh.then(async r => { if (!good(r)) return null; await r.clone().arrayBuffer(); return r; }).catch(() => null); // all of it, not just the start
  return (await Promise.race([soon, new Promise(ok => setTimeout(ok, WAIT, null))])) || kept;
}

async function file(ev) {
  const cache = await caches.open(NAME), kept = await cache.match(ev.request), forever = new URL(ev.request.url).searchParams.has("v");
  if (kept && forever) return kept;
  const fresh = fetch(ev.request).then(async r => { if (r.status === 200 && r.type === "basic") { const c = r.clone(); ev.waitUntil(cache.put(ev.request, c).catch(() => {})); } return r; }); // a full device just goes on without
  if (!kept) return fresh;
  ev.waitUntil(fresh.catch(() => {}));
  return kept;
}

self.addEventListener("install", ev => {
  // the page that asked for this has just fetched them all, so they mostly come from the browser's own store
  ev.waitUntil(fetch(scope.href).then(r => { if (r.ok) return keep(r, scope.href); }).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("ksbd-app-") && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", ev => {
  const r = ev.request, u = new URL(r.url);
  if (r.method !== "GET" || !u.href.startsWith(site) || r.headers.has("range")) return;
  if (r.mode === "navigate") { if (u.href.startsWith(scope.href)) ev.respondWith(page(ev)); return; }
  if (u.href.startsWith(site + "assets/") && !u.href.startsWith(site + "assets/music/")) ev.respondWith(file(ev));
});
