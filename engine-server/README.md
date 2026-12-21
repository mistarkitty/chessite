# Chessite Stockfish Server

A small HTTP wrapper around the native Stockfish binary for Oracle Cloud Always Free Ampere A1 (ARM64).

## Build and run

```bash
docker build -t chessite-stockfish .
docker run --rm -p 8080:8080 -e ENGINE_API_TOKEN="your-long-random-token" chessite-stockfish
```

Health check: `GET /health`

Analysis: `POST /analyze` with JSON `{"fen":"...","depth":16,"multi":1}` and header `Authorization: Bearer your-long-random-token`.

The Worker proxies browser requests to this service. Configure these Worker variables after the Oracle instance is deployed:

- `STOCKFISH_ORIGIN`: server origin, for example `http://YOUR_PUBLIC_IP:8080` (prefer HTTPS through a reverse proxy before public use).
- `STOCKFISH_TOKEN`: same random token supplied as `ENGINE_API_TOKEN` to the container.

Do not expose the server without the token. The browser never receives the token.
