# KSBD relay

Play mode can share a fight between people on different devices. One player's browser, the host, runs the fight; this small Cloudflare Worker passes messages between it and the others. It knows nothing of the game and stores nothing of a fight: a room is only a hash of its host's key, forgotten a day after everyone has gone.

The other end is `docs/assets/play-together.js`.

## How it was set up

1. Make a free account at Cloudflare.
2. In its dashboard: **Workers & Pages**, **Create application**, **GitHub**, and choose this repository.
3. Set the project name to `ksbd-relay` (it has to match `wrangler.toml`) and the root directory to `relay`. Leave the build command empty and the deploy command as `npx wrangler deploy`. Save and deploy.
4. Open the address it gives, such as `https://ksbd-relay.NAME.workers.dev`. It should say "The KSBD relay is running."
5. Put that address in `RELAY` near the top of `docs/assets/play-together.js`, starting `wss://` instead of `https://` and with no slash at the end.

This is done: the relay runs at `ksbd-relay.neffable.au`, a custom domain added to the Worker in Cloudflare's dashboard (**Domains**). A push to `main` deploys it again.

Setting `RELAY` to `""` goes back to sharing a fight only between tabs of one browser.

## Feedback

The app's Feedback screen (`docs/assets/play-feedback.js`) posts to `/feedback` here, and the Worker emails it on. The address it goes to is only in the Worker's settings. **Never write it in this repository**, which is public.

To set it up, in Cloudflare's dashboard:

1. **Compute**, **Email Service**, **Email Sending**, **Onboard Domain**: choose `neffable.au`, then **Done**. This is the domain of `FEEDBACK_FROM` in `wrangler.toml`.
2. **Compute**, **Email Service**, **Email Routing**, **Destination Addresses**: add the address feedback should go to, then open the email Cloudflare sends there and confirm it. It has to be one that already receives mail. On the free plan a Worker can only email confirmed addresses.
3. **Workers & Pages**, **ksbd-relay**, **Settings**, **Variables and Secrets**, **Add**: type **Secret**, name `FEEDBACK_TO`, value the same address, then **Deploy**. It has to be a Secret: a plain variable is wiped by the next deploy. Use the Worker's own **Variables and Secrets**, not the box of the same name further down under **Builds**: that one is only there while building, and the Worker never sees it.
4. Open `https://ksbd-relay.neffable.au/feedback`. It should say "Feedback is ready."

"Not found" there means Cloudflare is still running an older version of the Worker. In **Workers & Pages**, **ksbd-relay**, **Settings**, **Builds**, check that this repository is connected, with root directory `relay`, branch `main` and deploy command `npx wrangler deploy`. If it says "This project is disconnected from your Git account", the repository's name is still shown but nothing is built: press **Disconnect**, then connect it again. A new connection only builds at the next push to `main`. If a build failed, its log is under **Deployments**, **View build history**, and **Retry build** runs it again.

Against spam, it only answers pages in `ORIGINS`, and takes 10 reports a day from one network and 100 a day in all (`DAY_EACH` and `DAY_ALL` in `worker.js`). A report that can't be sent isn't kept: the player is told, and can copy it.

## Who can use it

Only pages listed in `ORIGINS` in `wrangler.toml`. Anyone with a room's link can join it, up to eight guests. The host's place in a room is tied to a secret key in their browser, and so is each guest's.

## Trying it here

```
cd relay && npm install
npx wrangler dev --port 8799 --var ORIGINS:http://localhost:8123
RELAY=ws://localhost:8799 node ../tools/play-fights/together.js <built site>
node ../tools/play-fights/feedback.js <built site> # runs the Worker itself; its emails are only written to files
```
