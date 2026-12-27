(() => {
  if (window.__chessiteEngineExtensionV2) return;
  window.__chessiteEngineExtensionV2 = true;

  const DEFAULTS = { enabled: true, arrows: true, eval: true, autoplay: false, depth: 16 };
  const FILES = "abcdefgh";
  let settings = { ...DEFAULTS };
  let board = null, panel = null, arrowLayer = null, worker = null;
  let boardObserver = null, rootObserver = null, timer = 0, engineLoading = false;
  let lastFen = "", bestMove = "", score = "—", searching = false, engineReady = false;
  let closedByUser = false, flipped = false, lastError = "";

  const el = (tag, attrs = {}, text = "") => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === "style") node.style.cssText = value;
      else if (key === "className") node.className = value;
      else node.setAttribute(key, value);
    });
    if (text) node.textContent = text;
    return node;
  };

  function getBoard() { return document.querySelector("#board.board, #board"); }

  function readPosition() {
    board = getBoard();
    if (!board) return null;
    const squares = [...board.querySelectorAll(".square[data-square]")];
    if (squares.length !== 64) return null;

    const placement = [];
    for (let rank = 8; rank >= 1; rank--) {
      let row = "", empty = 0;
      for (const file of FILES) {
        const square = board.querySelector('.square[data-square="' + file + rank + '"]');
        const piece = square?.querySelector("img.piece:not(.premove-piece)");
        if (!piece) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        const match = (piece.getAttribute("src") || "").match(/\/([wb])([KQRBNP])\.svg(?:\?|$)/i);
        if (!match) return null;
        const letter = match[2].toLowerCase();
        row += match[1] === "w" ? letter.toUpperCase() : letter;
      }
      if (empty) row += empty;
      placement.push(row);
    }

    const whiteTurn = document.querySelector("#whiteTurn")?.textContent?.trim().toUpperCase();
    const blackTurn = document.querySelector("#blackTurn")?.textContent?.trim().toUpperCase();
    let turn = "w";
    if (whiteTurn === "TO MOVE" || whiteTurn === "YOUR TURN") turn = "w";
    else if (blackTurn === "TO MOVE" || blackTurn === "YOUR TURN") turn = "b";
    else {
      const status = document.querySelector("#gameStatus")?.textContent || "";
      const m = status.match(/^(White|Black) to move/i);
      if (m) turn = m[1].toLowerCase() === "white" ? "w" : "b";
      else return null;
    }

    // Preserve possible castling rights when the king and rook are still on
    // their home squares. This is conservative about missing rights after a
    // king/rook moved away and returned, but avoids disabling castling outright.
    const pieceAt = (sq) => board.querySelector('.square[data-square="' + sq + '"] img.piece:not(.premove-piece)')?.getAttribute("src") || "";
    const isPiece = (sq, color, type) => new RegExp("/" + color + type + "\\.svg(?:\\?|$)", "i").test(pieceAt(sq));
    let castling = "";
    if (isPiece("e1", "w", "K")) {
      if (isPiece("h1", "w", "R")) castling += "K";
      if (isPiece("a1", "w", "R")) castling += "Q";
    }
    if (isPiece("e8", "b", "K")) {
      if (isPiece("h8", "b", "R")) castling += "k";
      if (isPiece("a8", "b", "R")) castling += "q";
    }
    if (!castling) castling = "-";

    let ep = "-";
    const lastSquares = [...board.querySelectorAll(".square.last[data-square]")];
    if (lastSquares.length === 2) {
      const from = lastSquares.find(s => s.querySelector("img.piece") === null)?.dataset.square;
      const to = lastSquares.find(s => s.dataset.square !== from)?.dataset.square;
      if (from && to && from[0] === to[0] && Math.abs(Number(from[1]) - Number(to[1])) === 2) {
        ep = from[0] + ((Number(from[1]) + Number(to[1])) / 2);
      }
    }
    flipped = squares[0]?.dataset.square === "h1" || board.classList.contains("flipped");
    return placement.join("/") + " " + turn + " " + castling + " " + ep + " 0 1";
  }

  function makePanel() {
    if (panel?.isConnected) return;
    panel = el("section", { id: "chessite-engine-panel", style:
      "position:fixed;z-index:2147483646;top:14px;right:14px;width:260px;background:#151b27;color:#edf2fb;border:1px solid #35445d;border-radius:10px;box-shadow:0 8px 30px #0008;font:13px/1.4 system-ui,sans-serif;padding:12px;box-sizing:border-box"
    });
    const style = el("style");
    style.textContent = `
      #chessite-engine-panel *{box-sizing:border-box}
      #chessite-engine-panel .ce-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
      #chessite-engine-panel .ce-title{font-weight:750;font-size:14px;letter-spacing:.2px}
      #chessite-engine-panel button{font:inherit;cursor:pointer}
      #chessite-engine-panel .ce-close{border:0;background:transparent;color:#aebbd0;font-size:20px;line-height:20px;padding:0 2px}
      #chessite-engine-panel .ce-status{color:#aebbd0;font-size:11px;margin:4px 0 8px;min-height:16px;overflow-wrap:anywhere}
      #chessite-engine-panel .ce-score{font-size:25px;font-weight:750;margin:5px 0;color:#fff}
      #chessite-engine-panel .ce-row{display:flex;align-items:center;justify-content:space-between;margin:7px 0}
      #chessite-engine-panel label{display:flex;align-items:center;gap:7px}
      #chessite-engine-panel input[type=range]{width:100%;accent-color:#78a9ff}
      #chessite-engine-panel input{accent-color:#78a9ff}
      #chessite-engine-panel .ce-depth{display:flex;justify-content:space-between;color:#c6d2e5;font-size:11px;margin-top:8px}
      #chessite-engine-panel .ce-move{font-size:13px;color:#ffd45c;font-weight:700;min-height:19px}
      #chessite-engine-panel .ce-foot{color:#8393ad;font-size:10px;margin-top:8px}
      #chessite-engine-arrows{pointer-events:none!important}
    `;
    const head = el("div", { className: "ce-head" });
    head.append(el("div", { className: "ce-title" }, "♞ Chessite Engine"));
    const close = el("button", { className: "ce-close", type: "button", title: "Close engine panel", "aria-label": "Close" }, "×");
    close.addEventListener("click", () => { closedByUser = true; panel.remove(); panel = null; });
    head.append(close);
    panel.append(style, head);
    const status = el("div", { className: "ce-status", id: "ce-status" }, "Waiting for a Chessite game…");
    const scoreNode = el("div", { className: "ce-score", id: "ce-score" }, "—");
    const moveNode = el("div", { className: "ce-move", id: "ce-move" }, "Best move: —");
    panel.append(status, scoreNode, moveNode);

    const addToggle = (key, label) => {
      const row = el("div", { className: "ce-row" });
      const text = el("span", {}, label);
      const input = el("input", { type: "checkbox" });
      input.checked = !!settings[key];
      input.addEventListener("change", () => {
        settings[key] = input.checked;
        chrome.storage.sync.set({ [key]: input.checked });
        if (key === "enabled" && !input.checked) stopSearch();
        schedule();
      });
      row.append(text, input); panel.append(row);
    };
    addToggle("enabled", "Engine enabled");
    addToggle("arrows", "Best-move arrow");
    addToggle("eval", "Evaluation");
    addToggle("autoplay", "Autoplay best move");

    const depthRow = el("div", { className: "ce-depth" });
    const depthLabel = el("span", {}, "Search depth");
    const depthValue = el("b", { id: "ce-depth-value" }, String(settings.depth));
    depthRow.append(depthLabel, depthValue);
    const depth = el("input", { type: "range", min: "8", max: "22", step: "1", value: String(settings.depth), style: "width:100%" });
    depth.addEventListener("input", () => {
      settings.depth = Number(depth.value);
      depthValue.textContent = depth.value;
      chrome.storage.sync.set({ depth: settings.depth });
      schedule();
    });
    panel.append(depthRow, depth, el("div", { className: "ce-foot" }, "Runs locally in your browser"));
    document.documentElement.appendChild(panel);
  }

  function updatePanel(message) {
    if (!panel?.isConnected) {
      if (closedByUser) return;
      makePanel();
    }
    const status = panel.querySelector("#ce-status");
    const scoreNode = panel.querySelector("#ce-score");
    const moveNode = panel.querySelector("#ce-move");
    if (status) status.textContent = message || lastError || (searching ? "Stockfish is calculating…" : "Ready");
    if (scoreNode) scoreNode.textContent = settings.eval ? score : "Evaluation hidden";
    if (moveNode) moveNode.textContent = bestMove && bestMove !== "(none)" ? "Best move: " + bestMove.slice(0, 4) : "Best move: —";
    const depth = panel.querySelector('input[type="range"]');
    if (depth && Number(depth.value) !== settings.depth) depth.value = String(settings.depth);
    const depthValue = panel.querySelector("#ce-depth-value");
    if (depthValue) depthValue.textContent = String(settings.depth);
    ["enabled","arrows","eval","autoplay"].forEach(key => {
      const row = [...panel.querySelectorAll(".ce-row")].find(r => r.textContent.startsWith(
        ({enabled:"Engine enabled",arrows:"Best-move arrow",eval:"Evaluation",autoplay:"Autoplay best move"})[key]
      ));
      const input = row?.querySelector("input");
      if (input) input.checked = !!settings[key];
    });
  }

  function ensureArrowLayer() {
    if (!board) return;
    if (getComputedStyle(board).position === "static") board.style.position = "relative";
    if (!arrowLayer || !arrowLayer.isConnected) {
      arrowLayer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      arrowLayer.id = "chessite-engine-arrows";
      arrowLayer.setAttribute("viewBox", "0 0 8 8");
      arrowLayer.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:25;overflow:visible;pointer-events:none";
      board.appendChild(arrowLayer);
    }
  }

  function point(square) {
    const file = FILES.indexOf(square[0]), rank = Number(square[1]);
    return flipped ? { x: 7 - file + .5, y: rank - .5 } : { x: file + .5, y: 8 - rank + .5 };
  }

  function drawArrow() {
    board = getBoard();
    if (!board) return;
    ensureArrowLayer();
    arrowLayer.replaceChildren();
    if (!settings.enabled || !settings.arrows || !bestMove || !/^[a-h][1-8][a-h][1-8]/.test(bestMove)) return;
    const a = point(bestMove.slice(0,2)), b = point(bestMove.slice(2,4));
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.id = "ce-arrow-head"; marker.setAttribute("markerWidth","5"); marker.setAttribute("markerHeight","5");
    marker.setAttribute("refX","4"); marker.setAttribute("refY","2.5"); marker.setAttribute("orient","auto");
    const head = document.createElementNS("http://www.w3.org/2000/svg","path");
    head.setAttribute("d","M0 0 L5 2.5 L0 5 Z"); head.setAttribute("fill","#ffd34e");
    marker.appendChild(head);
    const defs = document.createElementNS("http://www.w3.org/2000/svg","defs"); defs.appendChild(marker); arrowLayer.appendChild(defs);
    const line = document.createElementNS("http://www.w3.org/2000/svg","line");
    line.setAttribute("x1",a.x); line.setAttribute("y1",a.y); line.setAttribute("x2",b.x); line.setAttribute("y2",b.y);
    line.setAttribute("stroke","#ffd34e"); line.setAttribute("stroke-width",".15"); line.setAttribute("stroke-linecap","round");
    line.setAttribute("marker-end","url(#ce-arrow-head)"); arrowLayer.appendChild(line);
  }

  function stopSearch() {
    if (worker && searching) worker.postMessage("stop");
    searching = false;
    bestMove = "";
    drawArrow();
    updatePanel("Engine disabled");
  }

  async function startEngine() {
    if (worker || engineLoading) return;
    engineLoading = true;
    try {
      // A page-origin content script cannot directly construct a Worker from
      // chrome-extension://. Fetch the declared web-accessible engine file and
      // launch its source from a Blob URL instead. The hash tells Stockfish
      // where its companion WASM file lives.
      const engineUrl = chrome.runtime.getURL("engine/stockfish-19-lite-single.js");
      const wasmUrl = chrome.runtime.getURL("engine/stockfish-19-lite-single.wasm");
      const response = await fetch(engineUrl);
      if (!response.ok) throw new Error("Engine script request failed: " + response.status);
      const source = await response.text();
      const blobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      worker = new Worker(blobUrl + "#" + encodeURIComponent(wasmUrl));
      engineLoading = false;
      worker.addEventListener("error", () => URL.revokeObjectURL(blobUrl), { once: true });
      worker.onmessage = event => {
        const line = typeof event.data === "string" ? event.data : "";
        if (line === "uciok") { engineReady = true; worker.postMessage("isready"); }
        if (line === "readyok") { engineReady = true; if (lastFen && settings.enabled) runSearch(lastFen); }
        if (line.startsWith("info ")) {
          const cp = line.match(/\bscore cp (-?\d+)/), mate = line.match(/\bscore mate (-?\d+)/);
          if (cp) score = (Number(cp[1]) / 100).toFixed(2);
          if (mate) score = "M" + mate[1];
          updatePanel("Stockfish is calculating…");
        }
        if (line.startsWith("bestmove ")) {
          const move = line.split(/\s+/)[1];
          if (!searching) return;
          bestMove = move; searching = false;
          drawArrow(); updatePanel("Analysis complete");
          if (settings.autoplay && move && move !== "(none)") playMove(move);
        }
      };
      worker.onerror = () => { lastError = "Stockfish failed to load. Check the extension files."; searching = false; updatePanel(lastError); };
      worker.postMessage("uci");
    } catch (error) {
      engineLoading = false;
      lastError = "Could not start Stockfish: " + error.message;
      updatePanel(lastError);
    }
  }

  function runSearch(fen) {
    if (!worker || !engineReady || !settings.enabled || !fen) return;
    searching = true; bestMove = ""; score = "—";
    drawArrow(); updatePanel("Stockfish is calculating…");
    worker.postMessage("stop");
    worker.postMessage("position fen " + fen);
    worker.postMessage("go depth " + Math.max(8, Math.min(22, Number(settings.depth) || 16)));
  }

  function playMove(uci) {
    if (!settings.autoplay || !board || !uci || uci === "(none)") return;
    const from = board.querySelector('.square[data-square="' + uci.slice(0,2) + '"]');
    const to = board.querySelector('.square[data-square="' + uci.slice(2,4) + '"]');
    if (!from || !to) return;
    from.click();
    setTimeout(() => {
      to.click();
      if (uci.length > 4) setTimeout(() => {
        const choice = [...document.querySelectorAll("#promotionChoices button,.promotion button")].find(b =>
          (b.getAttribute("data-piece") || b.textContent || "").toLowerCase().includes(uci[4] === "q" ? "queen" : uci[4])
        );
        (choice || document.querySelector("#promotionChoices button,.promotion button"))?.click();
      }, 120);
    }, 100);
  }

  function analyze() {
    if (!settings.enabled) { updatePanel("Engine disabled"); return; }
    const fen = readPosition();
    if (!fen) {
      updatePanel(getBoard() ? "Waiting for a playable game…" : "Open a game to start analysis.");
      return;
    }
    if (fen === lastFen && (searching || bestMove)) return;
    lastFen = fen;
    startEngine().then(() => {
      if (engineReady) runSearch(fen);
      else updatePanel("Starting local Stockfish…");
    }).catch(error => {
      lastError = "Could not load Stockfish: " + error.message;
      updatePanel(lastError);
    });
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(analyze, 160);
  }

  function attachBoard(next) {
    if (boardObserver) boardObserver.disconnect();
    board = next; arrowLayer = null; lastFen = ""; bestMove = "";
    if (!board) { updatePanel("Open a game to start analysis."); return; }
    boardObserver = new MutationObserver(records => {
      const changed = records.some(record => {
        if (record.target instanceof Element && record.target.closest("#chessite-engine-arrows")) return false;
        if (record.addedNodes.length && [...record.addedNodes].every(n => n instanceof Element && n.id === "chessite-engine-arrows")) return false;
        return true;
      });
      if (changed) schedule();
    });
    boardObserver.observe(board, { childList:true, subtree:true, attributes:true, attributeFilter:["class","src"] });
    schedule();
  }

  chrome.storage.sync.get(DEFAULTS, stored => {
    settings = { ...DEFAULTS, ...stored };
    if (!closedByUser) makePanel();
    schedule();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    Object.entries(changes).forEach(([key, value]) => settings[key] = value.newValue);
    updatePanel(); schedule(); drawArrow();
  });

  rootObserver = new MutationObserver(() => {
    const next = getBoard();
    if (next !== board) attachBoard(next);
  });
  rootObserver.observe(document.documentElement, { childList:true, subtree:true });
  if (getBoard()) attachBoard(getBoard());
  window.addEventListener("resize", drawArrow);
  window.addEventListener("scroll", drawArrow, true);
})();