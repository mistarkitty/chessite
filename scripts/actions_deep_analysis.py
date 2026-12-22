#!/usr/bin/env python3
"""Analyze every position in a PGN with Stockfish and query Lichess Cloud Eval."""

import concurrent.futures
import json
import os
import sys
import time
from pathlib import Path

import chess
import chess.engine
import chess.pgn
import requests

PGN_PATH = Path(sys.argv[1])
OUTPUT_PATH = Path(sys.argv[2])
DEPTH = max(1, min(30, int(os.getenv("ANALYSIS_DEPTH", "30"))))
MULTIPV = max(1, min(5, int(os.getenv("ANALYSIS_MULTIPV", "3"))))
THREADS = max(1, min(2, os.cpu_count() or 2))
HASH_MB = 1024
LICHESS_URL = "https://lichess.org/api/cloud-eval"
USER_AGENT = "Chessite deep analysis (https://chessite.pages.dev)"


def query_cloud(item):
    index, fen = item
    for attempt in range(3):
        try:
            response = requests.get(
                LICHESS_URL,
                params={"fen": fen, "multiPv": min(MULTIPV, 5), "variant": "standard"},
                headers={"User-Agent": USER_AGENT},
                timeout=12,
            )
            if response.status_code == 404:
                return index, {"available": False}
            if response.status_code == 429:
                time.sleep(2 ** attempt)
                continue
            response.raise_for_status()
            return index, {"available": True, "data": response.json()}
        except Exception as exc:
            if attempt == 2:
                return index, {"available": False, "error": str(exc)}
            time.sleep(1 + attempt)
    return index, {"available": False}


def main():
    with PGN_PATH.open(encoding="utf-8", errors="replace") as handle:
        game = chess.pgn.read_game(handle)
    if game is None:
        raise SystemExit("The supplied PGN could not be parsed.")

    board = game.board()
    positions = [{"ply": 0, "fen": board.fen(), "played": None}]
    for ply, move in enumerate(game.mainline_moves(), start=1):
        san = board.san(move)
        board.push(move)
        positions.append({"ply": ply, "fen": board.fen(), "played": san})

    # Query independent cloud positions concurrently, without overwhelming Lichess.
    cloud = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(query_cloud, (i, p["fen"])) for i, p in enumerate(positions)]
        for future in concurrent.futures.as_completed(futures):
            i, result = future.result()
            cloud[i] = result

    engine_path = os.getenv("STOCKFISH_PATH", "stockfish")
    results = []
    with chess.engine.SimpleEngine.popen_uci(engine_path) as engine:
        engine.configure({"Threads": THREADS, "Hash": HASH_MB})
        for index, position in enumerate(positions):
            board = chess.Board(position["fen"])
            infos = engine.analyse(board, chess.engine.Limit(depth=DEPTH), multipv=MULTIPV)
            lines = []
            for info in infos if isinstance(infos, list) else [infos]:
                score = info["score"].pov(chess.WHITE)
                pv_board = board.copy()
                pv_uci = []
                pv_san = []
                for pv_move in info.get("pv", []):
                    pv_san.append(pv_board.san(pv_move))
                    pv_uci.append(pv_board.uci(pv_move))
                    pv_board.push(pv_move)
                lines.append({
                    "multipv": info.get("multipv", 1),
                    "score_cp_white": score.score(mate_score=100000),
                    "mate_white": score.mate(),
                    "depth": info.get("depth"),
                    "nodes": info.get("nodes"),
                    "nps": info.get("nps"),
                    "pv": pv_uci,
                    "san": pv_san,
                })
            results.append({
                **position,
                "stockfish": {"version": "19", "requested_depth": DEPTH, "threads": THREADS, "hash_mb": HASH_MB, "lines": lines},
                "lichess_cloud": cloud.get(index, {"available": False}),
            })
            print(f"Analyzed position {index + 1}/{len(positions)} at depth {infos[0].get('depth', 0) if isinstance(infos, list) else infos.get('depth', 0)}", flush=True)

    payload = {
        "engine": "Stockfish 19",
        "requested_depth": DEPTH,
        "multipv": MULTIPV,
        "positions": results,
        "headers": dict(game.headers),
    }
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(results)} analyzed positions to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
