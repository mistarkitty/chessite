# Chessite Stockfish Server

A persistent native Stockfish HTTP service for Oracle Cloud Always Free Ampere A1 (ARM64).

## Build and run

On the Oracle ARM64 VM:

```bash
docker build -t chessite-stockfish .
docker run -d --restart unless-stopped --name chessite-stockfish \
  -p 127.0.0.1:8080:8080 \
  -e ENGINE_API_TOKEN="your-long-random-token" \
  -e STOCKFISH_THREADS=2 \
  -e STOCKFISH_HASH_MB=512 \
  chessite-stockfish
```

The container binds only to localhost on the VM. **Do not expose port 8080 publicly.** Put an HTTPS reverse proxy or authenticated Cloudflare Tunnel in front of it before connecting the Worker.

Health check: `GET /health`

Analysis: `POST /analyze` with JSON `{"fen":"...","depth":16,"multi":1}` and header `Authorization: Bearer your-long-random-token`.

## Worker configuration

Set these Worker secrets after the Oracle server has a stable HTTPS URL:

- `STOCKFISH_ORIGIN`: HTTPS origin of the reverse proxy, without a trailing path.
- `STOCKFISH_TOKEN`: same random token supplied as `ENGINE_API_TOKEN` to the container.

For example, from the repository folder:

```bash
npx wrangler secret put STOCKFISH_ORIGIN
npx wrangler secret put STOCKFISH_TOKEN
```

The browser never receives the token. The Worker proxies requests to the engine. If the service is missing, unreachable, times out, or returns malformed data, Chessite falls back to its existing local Stockfish engine.
