# Chessite Engine Chrome Extension

## Install
1. Download the extension ZIP from the repository's Actions/Code archive or use the packaged ZIP attached to this release.
2. Extract the ZIP.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Select **Load unpacked** and choose the `extensions/chessite-engine` folder.

## Features
- Local Stockfish 19 Lite analysis in a Web Worker.
- Best-move arrow overlay on the Chessite board.
- Evaluation display.
- Optional autoplay.
- Search depth control (8–22).
- Popup settings synced with Chrome storage.

The extension only runs on chessite.org. Stockfish's JS and WASM files are packaged locally from Chessite's existing `engine/` assets. See `engine/COPYING.txt` for engine licensing.
