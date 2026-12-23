# Chessite

Chessite is a browser-based chess platform with local games, computer opponents, post-game analysis, player profiles, and online ranked matches.

## Project layout

```
assets/
  audio/
  avatars/
  pieces/
engine/
engine-server/
functions/
  api/
migrations/
scripts/
src/
styles/
index.html
online.html
profile.html
user.html
game.html
wrangler.toml
```

The HTML files define each page. Page styles live in `styles/`, browser logic lives in `scripts/`, and static media lives in `assets/`. The Cloudflare Worker API is in `src/worker.js`. Database migrations are in `migrations/`.

## Local development

Install the dependencies:

```sh
npm install
```

Run the API Worker locally:

```sh
npm run dev
```

The frontend is a static Cloudflare Pages site. Run it with a local static server from the repository root, or use the Cloudflare Pages development workflow configured for your account.

## Cloudflare deployment

The API Worker is configured in `wrangler.toml`.

Deploy the Worker:

```sh
npm run deploy
```

Apply D1 migrations to the configured remote database:

```sh
npm run db:migrate
```

The frontend should be deployed through the Cloudflare Pages project connected to this repository. Keep the Pages project root directory set to the repository root.

## Configuration

Secrets and local-only values belong in Wrangler secrets or an ignored `.dev.vars` file. Do not commit API tokens, private keys, passwords, or production credentials.

The Worker expects its Cloudflare bindings and any optional service credentials to be configured in the Cloudflare dashboard. The D1 database binding and Durable Object bindings are declared in `wrangler.toml`.

## License

Chessite's original project code is licensed under the GNU General Public License v3.0 only. See [LICENSE](LICENSE).

Third-party components and artwork are not relicensed by this notice. They remain subject to their own license terms and attribution requirements. The Stockfish engine's GPL notice is retained in `engine/COPYING.txt`. Review the license and attribution terms for each bundled piece set, avatar, sound, and other asset before redistributing those files.

## Third-party software

Chessite includes Stockfish engine files and multiple chess-piece sets. Their original license and attribution notices must remain with the corresponding assets. Review the licensing of every bundled asset before redistributing the repository.

## Development status

The project is actively developed. The default branch is the stable deployment source; larger refactors should be reviewed and tested on a separate branch before merging.
