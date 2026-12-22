# GitHub Actions deep analysis

This workflow is the first working Actions-based analysis runner for Chessite.

## Run it

1. Open the repository's **Actions** tab.
2. Select **Deep Chess Analysis**.
3. Select **Run workflow**.
4. Paste a completed game's PGN.
5. Keep depth at **30** and choose the desired MultiPV count.
6. Download the `chessite-depth-30-analysis` artifact when the run finishes.

The job builds the official Stockfish 19 source release, analyzes every position in the PGN, and concurrently queries Lichess Cloud Eval for those same positions. Lichess results are stored separately from Stockfish results; they are never treated as equivalent engine output.

## Current limits

- This is a manually triggered first stage. It does not yet submit jobs from the Chessite browser or send results back into saved-game analysis.
- Standard GitHub-hosted runner hardware is used. More parallel Stockfish searches are not automatically faster on the same CPU, so Stockfish uses two threads and Lichess requests use a separate four-request pool.
- Depth 30 is a requested search depth, not a guaranteed completion time. A long game can take a while.
- Results are downloadable as a JSON artifact and retained for 14 days.
- The browser's existing local Stockfish analysis remains independent and can serve as the immediate fallback.

No Cloudflare Worker secrets are needed for this manual workflow. Automatic Chessite submission and callback delivery will be the next integration stage.
