/* KSBD relay: passes messages between the players of a shared fight.
 *
 * It knows nothing about the game. A room has one host and up to MAX_GUESTS
 * guests. What a guest sends goes to the host; what the host sends goes to
 * every guest, or to the one it names. Nothing of a fight is stored: a room
 * keeps only a hash of its host's key, until a day after everyone has gone.
 *
 * Connect to /room/CODE?key=SECRET, with &host=1 for the host. A player's id is
 * worked out from their key, so knowing someone's id doesn't let you be them.
 *
 * Frames are text: a name, a line break, then the message.
 *   to the relay:   "<id, or empty for everyone>\n<message>"; also "ping", "!close" from the host,
 *                   and "!host <key>" from a guest who wants to take over
 *   from the relay: "<id>\n<message>"; also "pong", and "\n{...}" for the relay's own news:
 *                   {k:"in", me, here}, {k:"up", id}, {k:"down", id}, {k:"end", code},
 *                   {k:"yours"} or {k:"no"} in answer to "!host"
 *
 * docs/assets/play-together.js is the other end.
 *
 * It also takes the app's feedback (POST /feedback, from docs/assets/play-feedback.js)
 * and emails it to FEEDBACK_TO. That address is a secret in the Worker's settings and
 * must never be in this repository, in a reply or in a log. See README.md.
 */
import { DurableObject } from "cloudflare:workers";

const HOST = "host";
const MAX_GUESTS = 8;
const MAX_HOST = 1000000, MAX_GUEST = 300000; // characters in one message
const RATE_MS = 5000, RATE_HOST = 150, RATE_GUEST = 40; // messages in RATE_MS
const CHECK_MS = 60000, QUIET_MS = 75000; // players ping every 20 seconds
const CLAIM_MS = 8000; // how long a new host has to connect before someone else may ask
const KEEP_MS = 24 * 3600 * 1000;
// close codes the page acts on
const NO_ROOM = 4404, NOT_HOST = 4403, REPLACED = 4409, CLOSED = 4410, FULL = 4429, TOO_FAST = 4408, TOO_BIG = 4413;

// feedback: how long each part can be, and how many reports are taken in a day (UTC)
const KINDS = ["Bug", "Balance", "Idea"], MAX_TEXT = 2000, MAX_CONTACT = 100, MAX_DETAILS = 8000, MAX_BODY = 40000;
const DAY_EACH = 10, DAY_ALL = 100;

async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// one line, with nothing in it that could start another email header
const line = (s, n) => s.replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim().slice(0, n);

async function feedback(req, env) {
  const ready = !!(env.EMAIL && env.FEEDBACK_TO && env.FEEDBACK_FROM);
  // open it in a browser to see whether it's set up
  if (req.method === "GET") return new Response(ready ? "Feedback is ready.\n" : "Feedback isn't set up yet: see relay/README.md.\n");
  const origin = req.headers.get("Origin");
  if (!env.ORIGINS.split(" ").includes(origin)) return new Response("Not from here\n", { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  const say = (status, k) => Response.json({ k }, { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
  if (req.method !== "POST") return say(405, "method");
  if (!ready) return say(503, "off");
  if (!(+req.headers.get("Content-Length") <= MAX_BODY)) return say(413, "big");

  let f;
  try { f = JSON.parse(await req.text()); } catch (e) { return say(400, "bad"); }
  const str = (v, n) => (typeof v === "string" && v.length <= n ? v.trim() : null);
  const text = str(f && f.text, MAX_TEXT), contact = str(f && f.contact, MAX_CONTACT), details = str(f && f.details, MAX_DETAILS);
  if (!text || contact === null || details === null || !KINDS.includes(f.kind)) return say(400, "bad");

  // one network counts as one sender: an IPv4 address, or the first half of an IPv6 one
  const ip = req.headers.get("CF-Connecting-IP") || "", from = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
  if (!await env.ROOMS.get(env.ROOMS.idFromName("feedback")).mayReport(from)) return say(429, "many");

  const mail = {
    to: env.FEEDBACK_TO, from: { email: env.FEEDBACK_FROM, name: "KSBD feedback" },
    subject: "KSBD " + f.kind.toLowerCase() + ": " + line(text, 70),
    text: text + (contact ? "\n\nAnswer to: " + line(contact, MAX_CONTACT) : "") + "\n\n" + details + "\n",
  };
  if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(contact)) mail.replyTo = contact;
  try { await env.EMAIL.send(mail); } catch (e) {
    console.error("feedback not sent: " + ((e && e.code) || "no code")); // the message could hold the address
    return say(502, "unsent");
  }
  return say(200, "sent");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = /^\/room\/([A-Z0-9]{5,8})$/.exec(url.pathname);
    if (url.pathname === "/") return new Response("The KSBD relay is running.\n");
    if (url.pathname === "/feedback") return feedback(req, env);
    if (!m) return new Response("Not found\n", { status: 404 });
    if ((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket") return new Response("WebSocket only\n", { status: 426 });
    if (!env.ORIGINS.split(" ").includes(req.headers.get("Origin"))) return new Response("Not from here\n", { status: 403 });
    if (!/^[a-f0-9]{32}$/.test(url.searchParams.get("key") || "")) return new Response("Bad key\n", { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sent = new Map(); // socket -> [window start, messages], forgotten when the room sleeps
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // The room named "feedback" (no players' room can be: their codes are capitals) counts the day's
  // reports. It isn't a class of its own because that takes a migration, which can't be rolled back.
  async mayReport(from) {
    const day = new Date().toISOString().slice(0, 10);
    let d = await this.ctx.storage.get("reports");
    // the senders are kept as hashes, with a salt that's thrown away with them the next day
    if (!d || d.day !== day) d = { day, salt: crypto.randomUUID(), all: 0, each: {} };
    const who = (await hash(d.salt + from)).slice(0, 16);
    if (d.all >= DAY_ALL || (d.each[who] || 0) >= DAY_EACH) return false;
    d.all++; d.each[who] = (d.each[who] || 0) + 1;
    await this.ctx.storage.put("reports", d);
    return true;
  }

  // everyone connected, leaving out sockets that are on their way out
  all() { return this.ctx.getWebSockets().filter((ws) => ws.readyState === 1 && !ws.deserializeAttachment().gone); }
  idOf(ws) { return ws.deserializeAttachment().id; }
  drop(ws, code, why) {
    ws.serializeAttachment({ ...ws.deserializeAttachment(), gone: true });
    // said first in words, as some closes take seconds to reach the page
    this.send(ws, "\n" + JSON.stringify({ k: "end", code }));
    try { ws.close(code, why); } catch (e) { /* already closed */ }
  }
  send(ws, text) { try { ws.send(text); } catch (e) { /* its close event tells the others */ } }
  news(m, but) { for (const ws of this.all()) if (ws !== but) this.send(ws, "\n" + JSON.stringify(m)); }

  async fetch(req) {
    const url = new URL(req.url), isHost = url.searchParams.get("host") === "1";
    const h = await hash(url.pathname + " " + url.searchParams.get("key"));
    const id = isHost ? HOST : "p" + h.slice(0, 12);
    const [client, ws] = Object.values(new WebSocketPair());
    const refuse = (code, why) => { ws.accept(); ws.close(code, why); return new Response(null, { status: 101, webSocket: client }); };

    const room = await this.ctx.storage.get("room");
    if (!room && !isHost) return refuse(NO_ROOM, "no such room");
    if (room && isHost && room.hash !== h) return refuse(NOT_HOST, "that code is taken");
    if (!room) await this.ctx.storage.put("room", { hash: h });

    const before = this.all().filter((x) => this.idOf(x) === id);
    if (!isHost && !before.length && this.all().filter((x) => this.idOf(x) !== HOST).length >= MAX_GUESTS) return refuse(FULL, "the room is full");
    // the same player again: their phone came back before the old connection was missed
    before.forEach((x) => this.drop(x, REPLACED, "connected again"));

    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ id, at: Date.now(), room: url.pathname.slice(6) });
    this.send(ws, "\n" + JSON.stringify({ k: "in", me: id, here: [...new Set(this.all().map((x) => this.idOf(x)))] }));
    this.news({ k: "up", id }, ws);
    await this.ctx.storage.setAlarm(Date.now() + CHECK_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  tooFast(ws, isHost) {
    const now = Date.now();
    let r = this.sent.get(ws);
    if (!r || now - r[0] > RATE_MS) this.sent.set(ws, r = [now, 0]);
    return ++r[1] > (isHost ? RATE_HOST : RATE_GUEST);
  }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment();
    if (me.gone) return;
    const isHost = me.id === HOST;
    if (typeof data !== "string" || data.length > (isHost ? MAX_HOST : MAX_GUEST)) return this.left(ws, TOO_BIG, "too big");
    if (this.tooFast(ws, isHost)) return this.left(ws, TOO_FAST, "too many messages");
    if (data === "!close") {
      if (!isHost) return;
      for (const x of this.all()) this.drop(x, CLOSED, "the host closed the room");
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return;
    }
    // a guest takes over a room with no host: from now on its host is whoever has this key
    const claim = /^!host ([a-f0-9]{32})$/.exec(data);
    if (claim) {
      const room = await this.ctx.storage.get("room"), now = Date.now();
      const no = isHost || !room || now - (room.claim || 0) < CLAIM_MS || this.all().some((x) => this.idOf(x) === HOST);
      if (!no) await this.ctx.storage.put("room", { hash: await hash("/room/" + me.room + " " + claim[1]), claim: now });
      this.send(ws, "\n" + JSON.stringify({ k: no ? "no" : "yours" }));
      return;
    }
    const cut = data.indexOf("\n");
    if (cut < 0) return;
    const to = isHost ? data.slice(0, cut) : HOST, out = me.id + data.slice(cut);
    for (const x of this.all()) {
      const id = this.idOf(x);
      if (id !== me.id && (!to || id === to)) this.send(x, out);
    }
  }

  // a player's connection is over: hang up, and tell the rest
  left(ws, code, why) {
    const me = ws.deserializeAttachment();
    this.sent.delete(ws);
    if (me.gone) return;
    this.drop(ws, code, why);
    if (!this.all().some((x) => this.idOf(x) === me.id)) this.news({ k: "down", id: me.id });
  }
  webSocketClose(ws) { this.left(ws, 1000, "bye"); }
  webSocketError(ws) { this.left(ws, 1011, "error"); }

  // Every minute while anyone is connected: hang up on players who've gone quiet
  // (a phone that lost its signal never says goodbye). Once the room has stood
  // empty for a day, forget it.
  async alarm() {
    const now = Date.now();
    for (const ws of this.all()) {
      const heard = Math.max(ws.deserializeAttachment().at, +(this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0));
      if (now - heard > QUIET_MS) this.left(ws, 4000, "went quiet");
    }
    const room = await this.ctx.storage.get("room");
    if (!room) return;
    if (this.all().length) {
      if (room.empty) await this.ctx.storage.put("room", { ...room, empty: undefined });
      await this.ctx.storage.setAlarm(now + CHECK_MS);
    } else if (!room.empty) {
      await this.ctx.storage.put("room", { hash: room.hash, empty: now });
      await this.ctx.storage.setAlarm(now + KEEP_MS);
    } else if (now - room.empty >= KEEP_MS) await this.ctx.storage.deleteAll();
    else await this.ctx.storage.setAlarm(room.empty + KEEP_MS);
  }
}
