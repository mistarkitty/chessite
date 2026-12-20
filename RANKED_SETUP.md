# Chessite ranked backend

This adds the first ranked-online foundation to the existing Pages site:

- Username/password accounts (no email collection)
- PBKDF2 password hashing and opaque, HttpOnly session cookies
- D1 user, session, and match tables
- Separate matchmaking queues for each time control
- Rating-based opponent selection within the selected time control
- A top-100 leaderboard
- A Pages Function proxy so the browser can call `/api/*` on the Chessite site

Starting rating: **1000**. Supported controls: 1+0, 1+1, 3+0, 3+2, 5+0, 5+3, 10+0, 10+5, 15+10.

## Deploy

1. Install dependencies in this repository: `npm install`.
2. Create the D1 database: `npx wrangler d1 create chessite`.
3. Copy the database ID printed by Wrangler into `database_id` in `wrangler.toml`.
4. Apply the schema: `npx wrangler d1 migrations apply chessite --remote`.
5. Deploy the API Worker: `npm run deploy`.
6. In the Cloudflare Pages project settings, add the environment variable `CHESSITE_API_ORIGIN` with the Worker URL, for example `https://chessite-api.<your-workers-subdomain>.workers.dev`. Do not include a trailing slash.
7. Redeploy the Pages project so the `functions/api/[[path]].js` proxy is active.

The Pages Function proxies requests and cookies to the Worker, keeping browser requests same-origin. Do not expose the D1 database or bind it directly to the browser.

## Current scope

The account, session, leaderboard, and matchmaking foundation is in place. A successful pairing currently creates a match record and reports the opponent, side, and time control. **The live chess room, WebSocket move relay, authoritative clocks, result verification, Elo settlement, reconnect handling, and anti-cheat checks are not implemented yet.** The interface labels that boundary rather than pretending a matched pair can already play.

Before opening ranked play publicly, add request rate limits and account abuse controls. The current username/password setup intentionally has no email recovery flow.
