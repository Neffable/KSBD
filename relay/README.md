# KSBD relay

Play mode can share a fight between people on different devices. One player's browser, the host, runs the fight; this small Cloudflare Worker passes messages between it and the others. It knows nothing of the game and stores nothing of a fight: a room is only a hash of its host's key, forgotten a day after everyone has gone.

The other end is `docs/assets/play-together.js`.

## Switching it on

1. Make a free account at Cloudflare.
2. In its dashboard: **Workers & Pages**, **Create application**, **GitHub**, and choose this repository.
3. Set the project name to `ksbd-relay` (it has to match `wrangler.toml`) and the root directory to `relay`. Leave the build command empty and the deploy command as `npx wrangler deploy`. Save and deploy.
4. Open the address it gives, such as `https://ksbd-relay.NAME.workers.dev`. It should say "The KSBD relay is running."
5. Put that address in `RELAY` near the top of `docs/assets/play-together.js`, starting `wss://` instead of `https://` and with no slash at the end, and update "Play with friends" in `docs/rules/play.md`.

Until step 5, play mode only shares a fight between tabs of one browser. Emptying `RELAY` goes back to that.

## Who can use it

Only pages listed in `ORIGINS` in `wrangler.toml`. Anyone with a room's link can join it, up to eight guests. The host's place in a room is tied to a secret key in their browser, and so is each guest's.

## Trying it here

```
cd relay && npm install
npx wrangler dev --port 8799 --var ORIGINS:http://localhost:8123
RELAY=ws://localhost:8799 node ../tools/play-fights/together.js <built site>
```
