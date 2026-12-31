window.openOnlineRanked = async function () {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    location.href = response.ok ? "/online.html" : "/profile.html?mode=register";
  } catch {
    location.href = "/profile.html?mode=register";
  }
};
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id),
    screens = ["home", "modes", "games", "published", "ongoing", "spectate", "play", "review"];
  let puzzleHintArrows = [],
    puzzleAttemptsLeft = 3,
    puzzleHintUsed = false,
    puzzleCurrentThemes = [],
    puzzlePv = [],
    puzzleUserMoves = [],
    puzzleUserMoveIndex = 0,
    puzzleRating = Number(localStorage.getItem("chessite-puzzle-elo") || 1000),
    puzzleDatasetTotal = 0,
    puzzleBusy = false;
  let accountAppearance = null;
  let puzzleRatingStorageKey = "chessite-puzzle-elo";
  let puzzleStreakStorageKey = "chessite-puzzle-streak";
  let puzzleBonusStreakStorageKey = "chessite-puzzle-bonus-streak";
  let puzzleStreak = Number(localStorage.getItem(puzzleStreakStorageKey) || 0);
  let puzzleBonusStreak = Number(localStorage.getItem(puzzleBonusStreakStorageKey) || 0);
  let publishedFavoritesOnly = false,
    spectateTimer = null,
    spectateMatchId = null;
  const spectatorViewerId = (() => {
    let id = sessionStorage.getItem("chessite-spectator-id");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("chessite-spectator-id", id);
    }
    return id;
  })();
  function pieceAsset(color, type) {
    const saved =
        accountAppearance?.pieceStyle || localStorage.getItem("chessite-piece-style") || "default",
      style = ["default", "chessnut", "fantasy", "pixel", "governor", "celtic", "kosal"].includes(
        saved
      )
        ? saved
        : "default";
    return (
      "/assets/pieces/" +
      (style === "default" ? "cburnett" : style) +
      "/" +
      color +
      type.toUpperCase() +
      ".svg"
    );
  }
  function applyBoardStyle() {
    const style =
        accountAppearance?.boardStyle || localStorage.getItem("chessite-board-style") || "default",
      colors = {
        default: ["#e3e7ef", "#7185a5"],
        brown: ["#f0d9b5", "#b58863"],
        green: ["#eeeed2", "#769656"],
        blackwhite: ["#ffffff", "#000000"],
        red: ["#f0d0d0", "#b65d5d"],
        dark: ["#242424", "#000000"],
        light: ["#ffffff", "#bdbdbd"],
        checkers: ["#d94b4b", "#000000"],
        darkbrown: ["#9b704c", "#513522"],
        switch: ["#00a9e8", "#e6003d"],
        monochrome: ["#b8b8b8", "#333333"],
        holidays: ["#d9f2c2", "#c8323e"],
        rgb: ["#b8b8b8", "#333333"],
      }[style] || ["#e3e7ef", "#7185a5"];
    document.documentElement.style.setProperty("--board-light", colors[0]);
    document.documentElement.style.setProperty("--board-dark", colors[1]);
    document.documentElement.style.setProperty(
      "--coord-on-light",
      style === "dark" ? "#f2f2f2" : colors[1]
    );
    document.documentElement.style.setProperty(
      "--coord-on-dark",
      style === "dark" ? "#bdbdbd" : colors[0]
    );
    document.documentElement.dataset.boardStyle = style;
  }
  applyBoardStyle();
  fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const u = data?.user;
      if (!u) return;
      accountAppearance = {
        pieceStyle: u.piece_style || "default",
        boardStyle: u.board_style || "default",
        siteTheme: u.site_theme || "classic",
      };
      document.documentElement.dataset.siteTheme = accountAppearance.siteTheme;
      applyBoardStyle();
      if (typeof renderMoves === "function" && $("board")) renderMoves();
    })
    .catch(() => {});
  window.addEventListener("storage", (e) => {
    if (e.key === "chessite-board-style") applyBoardStyle();
  });
  const glyph = {
    w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" },
  };
  const BOT_ROSTER = [
    {
      category: "Beginner Bots",
      bots: [
        ["maya", "Maya", 250],
        ["eric", "Eric", 300],
        ["dave", "Dave", 450],
        ["liam", "Liam", 500],
      ],
    },
    {
      category: "Casual Bots",
      bots: [
        ["david", "David", 650],
        ["sophia", "Sophia", 750],
        ["dale", "Dale", 850],
        ["kitty", "Kitty", 950],
        ["lincoln", "Lincoln", 1000],
      ],
    },
    {
      category: "Intermediate Bots",
      bots: [
        ["jennifer", "Jennifer", 1150],
        ["bob", "Bob", 1250],
        ["james", "James", 1400],
        ["billy", "Billy", 1550],
      ],
    },
    {
      category: "Hard Bots",
      bots: [
        ["junior", "Junior", 1655],
        ["penny", "Penny", 1850],
        ["witty", "Witty", 1990],
        ["bonnie", "Bonnie", 2000],
      ],
    },
    {
      category: "Serious Bots",
      bots: [
        ["tushi", "Tushi", 2230],
        ["levy", "Levy", 2400],
      ],
    },
    {
      category: "Grandmaster Bots",
      bots: [
        ["gukesh", "Gukesh", 2710],
        ["hikaru", "Hikaru", 2790],
        ["fischer", "Fischer", 2790],
        ["magnus", "Magnus", 2800],
      ],
    },
    {
      category: "Joke Bots",
      bots: [
        ["claude", "Claude", 2700],
        ["blunderfish", "Blunderfish", 1],
        ["randomfish", "Randomfish", 0],
        ["kingfish", "Kingfish", 50],
        ["brilliantfish", "Brilliantfish", 3550],
        ["matefish", "Matefish", 3700],
        ["stalefish", "Stalefish", 3650],
        ["drawfish", "Drawfish", 3650],
      ],
    },
    {
      category: "Engine",
      bots: [
        ["stockfish-0", "Difficulty 0 Stockfish", 800],
        ["stockfish-1", "Difficulty 1 Stockfish", 1000],
        ["stockfish-2", "Difficulty 2 Stockfish", 1200],
        ["stockfish-3", "Difficulty 3 Stockfish", 1400],
        ["stockfish-4", "Difficulty 4 Stockfish", 1550],
        ["stockfish-5", "Difficulty 5 Stockfish", 1700],
        ["stockfish-6", "Difficulty 6 Stockfish", 1850],
        ["stockfish-7", "Difficulty 7 Stockfish", 2000],
        ["stockfish-8", "Difficulty 8 Stockfish", 2150],
        ["stockfish-9", "Difficulty 9 Stockfish", 2300],
        ["stockfish-10", "Difficulty 10 Stockfish", 2450],
        ["stockfish-11", "Difficulty 11 Stockfish", 2600],
        ["stockfish-12", "Difficulty 12 Stockfish", 2750],
        ["stockfish-13", "Difficulty 13 Stockfish", 2900],
        ["stockfish-14", "Difficulty 14 Stockfish", 3050],
        ["stockfish-15", "Difficulty 15 Stockfish", 3200],
        ["stockfish-16", "Difficulty 16 Stockfish", 3350],
        ["stockfish-17", "Difficulty 17 Stockfish", 3450],
        ["stockfish-18", "Difficulty 18 Stockfish", 3550],
        ["stockfish-19", "Difficulty 19 Stockfish", 3650],
        ["stockfish-20", "Difficulty 20 Stockfish", 3700],
      ],
    },
  ];
  const BOT_MAP = Object.fromEntries(
    BOT_ROSTER.flatMap((c) =>
      c.bots.map(([id, name, elo]) => [id, { id, name, elo, category: c.category }])
    )
  );
  const BOT_FLAGS = {
    maya: "fi",
    eric: "de",
    dave: "jp",
    liam: "ca",
    david: "br",
    sophia: "fr",
    dale: "it",
    kitty: "us",
    lincoln: "nl",
    jennifer: "au",
    bob: "gb",
    james: "es",
    billy: "pl",
    junior: "no",
    penny: "ie",
    witty: "gr",
    bonnie: "ch",
    tushi: "in",
    levy: "il",
    gukesh: "ae",
    hikaru: "us",
    fischer: "us",
    magnus: "dk",
  };
  let chosenBots = { w: "maya", b: "eric" };
  let game = new Chess(),
    startFen = new Chess().fen(),
    currentRatings = { w: 1200, b: 1200 },
    mode = "local",
    selected = null,
    dragFrom = null,
    dragBoardId = null,
    dragGhost = null,
    dragSource = null,
    suppressClick = false,
    flipped = false,
    reviewGame = null,
    reviewPly = 0,
    reviewMoves = [],
    manualMoveFlairs = Object.create(null),
    analysisToken = 0,
    analysisRunning = false,
    manualResult = null,
    manualResultReason = null,
    engine = null,
    engineReady = false,
    engineInitPromise = null,
    engineBusy = false,
    engineQueue = [],
    engineSearchQueue = Promise.resolve(),
    engineWait = null,
    botTimer = null,
    botSide = "b",
    botStrength = 6,
    botDelay = 650,
    botBusy = false,
    pendingPremoves = [],
    drawOffersThisGame = new Set(),
    botTypes = { w: "stockfish", b: "stockfish" },
    reviewResults = [],
    liveMoveAnalysis = [],
    currentEval = 0,
    gameArrows = [],
    reviewArrows = [],
    gameCircles = [],
    reviewCircles = [],
    arrowDrag = null,
    activeVariationId = null,
    variationPly = 0,
    variationSelected = null,
    variationAnalysisToken = 0,
    clockTimer = null,
    clockEnabled = false,
    currentTimeControl = null,
    clockRemaining = { w: 300000, b: 300000 },
    clockIncrement = 0,
    clockLastAt = 0,
    clockTurn = "w",
    liveAnalysisEnabled = false,
    liveAnalysisToken = 0,
    liveAnalysisFen = "",
    liveAnalysisResult = null,
    lastRattledCheck = null;
  function show(id) {
    screens.forEach((s) => $(s).classList.toggle("hidden", s !== id));
  }
  function toast(t) {
    $("toast").textContent = t;
    $("toast").classList.remove("hidden");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => $("toast").classList.add("hidden"), 2500);
  }
  const BOT_DIALOGUE = {
    maya: {
      start: ["Okay, let's try this.", "I have a plan. Probably.", "This should be interesting."],
      move: [
        "Wait, I meant to do that.",
        "I think that works?",
        "Let's see what happens.",
        "Not my worst move.",
      ],
    },
    eric: {
      start: ["Ready when you are.", "I've been practicing.", "Let's play."],
      move: ["Solid. I think.", "That was intentional.", "Keeping it simple.", "Your move."],
    },
    dave: {
      start: ["Let's have a good game.", "I've got a few ideas."],
      move: ["That's a useful move.", "Let's keep developing.", "I like this position."],
    },
    liam: {
      start: ["Let's do this.", "Time to focus."],
      move: ["One move at a time.", "That improves my position.", "Still in the game."],
    },
    david: {
      start: ["Let's see what you've got."],
      move: ["A sensible move.", "I'll take that.", "Let's keep going."],
    },
    sophia: {
      start: ["Good luck. You'll need it."],
      move: ["I saw that coming.", "Interesting choice.", "Let's put on some pressure."],
    },
    dale: {
      start: ["Ready to play."],
      move: ["That seems right.", "No need to rush.", "Position first."],
    },
    kitty: {
      start: ["Center first."],
      move: [
        "That knight looks useful.",
        "Was that a fork?",
        "I like this position.",
        "Lets see what happens.",
        "Probably should have calculated that trade.",
      ],
    },
    lincoln: {
      start: ["Let's get started."],
      move: ["A little development.", "I can work with this.", "Keeping the pressure on."],
    },
    jennifer: {
      start: ["Let's make this interesting."],
      move: [
        "That creates a threat.",
        "I'll improve my position.",
        "You have to watch that square.",
      ],
    },
    bob: {
      start: ["Time for chess."],
      move: ["Calculated.", "That's a decent move.", "Let's see the reply."],
    },
    james: {
      start: ["Let's play properly."],
      move: ["The position is changing.", "I like my chances.", "That was necessary."],
    },
    billy: {
      start: ["Here we go!"],
      move: ["Didn't miss that one.", "That's a move.", "Let's keep moving."],
    },
    junior: {
      start: ["Ready? Let's play."],
      move: ["You should reconsider that.", "I have a follow-up.", "Pressure is building."],
    },
    penny: {
      start: ["Let's have a sharp game."],
      move: [
        "A useful improvement.",
        "I planned for that.",
        "The position is getting interesting.",
      ],
    },
    bonnie: {
      start: ["Let's see how this goes."],
      move: ["I found a better square.", "That should hold.", "Your move."],
    },
    tushi: {
      start: ["Try not to disappoint me.", "Let's see you defend."],
      move: [
        "Is that really your move?",
        "I was hoping you'd do that.",
        "This is going to hurt your position.",
      ],
    },
    levy: {
      start: ["Let us see what we have got."],
      move: [
        "That's a move. It's definitely a move.",
        "Wait, that's actually interesting.",
        "You cannot just leave that hanging!",
        "We take those.",
      ],
    },
    witty: {
      start: ["Greetings, Earth chess player.", "Prepare for extraterrestrial theory."],
      move: [
        "The galaxy approves.",
        "A calculated transmission.",
        "Earthlings rarely see that coming.",
      ],
    },
    gukesh: {
      start: ["Let's begin."],
      move: ["I will stay patient.", "The position matters.", "Let's calculate carefully."],
    },
    hikaru: {
      start: ["Alright, let's go.", "This should be fun."],
      move: [
        "Pretty straightforward.",
        "I like this.",
        "Okay, that's interesting.",
        "Speedrun time.",
      ],
    },
    fischer: {
      start: ["I intend to win."],
      move: [
        "A precise move.",
        "That is the correct idea.",
        "Chess is about the truth of the position.",
      ],
    },
    magnus: {
      start: ["Let's play."],
      move: ["Nothing unusual.", "A small improvement.", "The position speaks for itself."],
    },
    claude: {
      start: ["I have evaluated the position."],
      move: [
        "The strongest continuation is clear.",
        "A small positional improvement.",
        "I see no reason to complicate this.",
        "The evaluation remains favorable.",
      ],
    },
    blunderfish: {
      start: ["I am objectively winning."],
      move: [
        "Brilliant. Absolutely brilliant.",
        "I meant to hang that.",
        "Still better. Somehow.",
        "Calculated with 400% accuracy.",
      ],
    },
    randomfish: {
      start: ["b7??"],
      move: [
        "I have selected a move.",
        "The dice have spoken.",
        "That square looked nice.",
        "Randomness is a strategy.",
      ],
    },
    kingfish: {
      start: ["The king shall lead."],
      move: [
        "The king advances.",
        "A king is a fighting piece.",
        "No retreat. Only king.",
        "Royal activity.",
      ],
    },
    brilliantfish: {
      start: ["Prepare for perfection."],
      move: ["A masterpiece.", "The engine fears me.", "That was probably brilliant."],
    },
    matefish: {
      start: ["The shortest route to checkmate."],
      move: ["Every move has a purpose.", "The mating net tightens."],
    },
    stalefish: {
      start: ["A stalemate is a masterpiece."],
      move: ["No legal moves? Perfect.", "The board is running out of options."],
    },
    drawfish: {
      start: ["A draw is the destination."],
      move: ["Simplify. Repeat. Draw.", "Half a point is enough."],
    },
    stockfish: { start: [""], move: [""] },
  };
  function botDialogue(personality, move) {
    const lines = BOT_DIALOGUE[personality];
    if (!lines) return null;
    if (game.in_checkmate()) return lines.mate?.[0] || "Checkmate.";
    if (game.in_check())
      return lines.check?.[Math.floor(Math.random() * lines.check.length)] || "Check.";
    if (move && move.captured)
      return lines.capture?.[Math.floor(Math.random() * lines.capture.length)] || null;
    if (Math.random() > 0.22) return null;
    const pool = lines.move || [];
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }
  function showBotDialogue(color, message) {
    const el = $(color === "w" ? "whiteDialogue" : "blackDialogue");
    if (el) el.textContent = message || "";
  }
  const soundFiles = {
      move: "Move.mp3",
      capture: "Capture.mp3",
      select: "Select.mp3",
      check: "Capture.mp3",
      checkmate: "Capture.mp3",
      draw: "Draw.mp3",
    },
    soundCache = {};
  function playSound(name) {
    const file = soundFiles[name];
    if (!file) return;
    let audio = soundCache[name];
    if (!audio) {
      audio = new Audio("/assets/audio/" + file);
      soundCache[name] = audio;
    }
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.playbackRate = name === "check" ? 1.25 : name === "checkmate" ? 0.8 : 1;
      const playing = audio.play();
      if (playing && playing.catch) playing.catch(() => {});
    } catch (e) {}
  }
  function playMoveSound(move) {
    if (game.in_checkmate()) playSound("checkmate");
    else if (game.in_draw()) playSound("draw");
    else if (game.in_check()) playSound("check");
    else if (move && move.captured) playSound("capture");
    else playSound("move");
  }
  const allowedMoveGrades = new Set([
    "Brilliant",
    "Great",
    "Best",
    "Forced",
    "Good",
    "Book",
    "Inaccuracy",
    "Miss",
    "Mistake",
    "Blunder",
    "Extraordinary",
    "Horrible",
    "Amazing",
    "Disastrous",
  ]);
  function normalizeMoveGrade(value) {
    return typeof value === "string" && allowedMoveGrades.has(value) ? value : "Unclassified";
  }
  function sanitizeSavedGameAnalysis(record) {
    if (!record || typeof record !== "object") return false;
    let changed = false;
    const cleanGrade = (item, key) => {
      if (!item || typeof item !== "object" || typeof item[key] !== "string" || !item[key]) return;
      const normalized = normalizeMoveGrade(item[key]);
      if (normalized !== item[key]) {
        item[key] = normalized;
        changed = true;
      }
    };
    for (const move of record.analysis?.moves || []) {
      cleanGrade(move, "grade");
      cleanGrade(move, "classification");
      cleanGrade(move, "category");
    }
    for (const variation of record.variations || []) {
      for (const position of variation.analysis || []) cleanGrade(position, "moveGrade");
    }
    return changed;
  }
  function getSaved() {
    try {
      return JSON.parse(localStorage.getItem("chessite-games") || "[]");
    } catch (e) {
      return [];
    }
  }
  function renderHomeRecent() {
    const box = $("homeRecentList");
    if (!box) return;
    const games = getSaved().slice(0, 5);
    box.innerHTML = "";
    if (!games.length) {
      const empty = document.createElement("div");
      empty.className = "home-recent-empty";
      empty.textContent = "No games saved on this device.";
      box.appendChild(empty);
      return;
    }
    games.forEach((g) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "home-recent-game";
      const info = document.createElement("span");
      info.className = "home-recent-info";
      const title = document.createElement("strong");
      title.textContent = g.name || (g.white || "White") + " vs " + (g.black || "Black");
      const meta = document.createElement("small");
      meta.textContent =
        (g.white || "White") +
        " vs " +
        (g.black || "Black") +
        " · " +
        new Date(g.date).toLocaleDateString() +
        " · " +
        (g.moves?.length || 0) +
        " plies";
      info.append(title, meta);
      const result = document.createElement("b");
      result.textContent =
        g.result === "1-0"
          ? "1-0"
          : g.result === "0-1"
            ? "0-1"
            : g.result === "1/2-1/2"
              ? "½"
              : "…";
      item.append(info, result);
      item.onclick = () => openReview(g.id);
      box.appendChild(item);
    });
  }
  function makeOwnerToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function parsePgnClockAnnotations(raw, moveCount) {
    const clocks = Array(moveCount).fill(null),
      text = String(raw || "").replace(/^\s*\[[^\n]*\]\s*$/gm, "");
    let i = 0,
      ply = -1,
      variation = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === "{") {
        const end = text.indexOf("}", i + 1);
        if (end < 0) break;
        if (!variation && ply >= 0) {
          const body = text.slice(i + 1, end),
            match = body.match(/\[%clk\s+([0-9]+:[0-5]?[0-9]:[0-5]?[0-9](?:\.[0-9]+)?)\]/i);
          if (match) clocks[ply] = match[1];
        }
        i = end + 1;
        continue;
      }
      if (ch === ";") {
        const end = text.indexOf("\n", i);
        i = end < 0 ? text.length : end + 1;
        continue;
      }
      if (ch === "(") {
        variation++;
        i++;
        continue;
      }
      if (ch === ")") {
        variation = Math.max(0, variation - 1);
        i++;
        continue;
      }
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      let end = i;
      while (end < text.length && !/\s|\{|\}|\(|\)|;/.test(text[end])) end++;
      const token = text.slice(i, end);
      i = end;
      if (variation || !token) continue;
      const san = token.replace(/^\d+\.(?:\.\.)?/, "");
      if (
        !san ||
        /^\$\d+$/.test(san) ||
        /^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(san) ||
        /^\d+\.{1,3}$/.test(token)
      )
        continue;
      if (/^(?:e\.p\.|!?|\?+|!+)$/.test(san)) continue;
      if (ply + 1 < moveCount) ply++;
    }
    return clocks;
  }
  function formatRecordedClock(value) {
    return value == null ? "—" : String(value);
  }
  function recordedClocksAt(ply, moves) {
    const clocks = { w: null, b: null };
    for (let i = 0; i < Math.min(ply, moves.length); i++) {
      const m = moves[i];
      if (m.clock != null) clocks[m.color || (i % 2 ? "b" : "w")] = m.clock;
    }
    return clocks;
  }
  function buildReviewPgn(g) {
    const headers = [
      ["Event", g.name || "Chessite game"],
      ["White", g.white || "White"],
      ["Black", g.black || "Black"],
      ["Result", g.result || "*"],
    ];
    if (g.whiteElo != null) headers.push(["WhiteElo", String(g.whiteElo)]);
    if (g.blackElo != null) headers.push(["BlackElo", String(g.blackElo)]);
    if (g.timeControl) headers.push(["TimeControl", String(g.timeControl)]);
    if (g.startFen && g.startFen !== new Chess().fen()) {
      headers.push(["SetUp", "1"], ["FEN", g.startFen]);
    }
    const game = new Chess(g.startFen || undefined),
      parts = [];
    (g.moves || []).forEach((m) => {
      const before = game.turn(),
        moveNumber = Number(game.fen().split(" ")[5]) || 1,
        played = game.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      if (!played) return;
      if (before === "w") parts.push(moveNumber + ".");
      else if (game.history().length === 1) parts.push(moveNumber + "...");
      parts.push(played.san);
      if (m.clock != null) parts.push("{[%clk " + m.clock + "]}");
    });
    const movetext = parts.join(" ") + " " + (g.result || "*");
    return (
      headers
        .map(
          ([k, v]) => "[" + k + ' "' + String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"]'
        )
        .join("\n") +
      "\n\n" +
      movetext.trim()
    );
  }
  function publicGamePayload(g) {
    return {
      name: g.name || "Untitled game",
      date: g.date || new Date().toISOString(),
      white: g.white || "White",
      black: g.black || "Black",
      whiteAvatar: g.whiteAvatar || null,
      blackAvatar: g.blackAvatar || null,
      whiteElo: g.whiteElo ?? null,
      blackElo: g.blackElo ?? null,
      whiteTitle: g.whiteTitle || "",
      blackTitle: g.blackTitle || "",
      result: g.result || "*",
      timeControl: g.timeControl || null,
      startFen: g.startFen || new Chess().fen(),
      moves: g.moves || [],
      analysis: g.analysis || null,
      variations: g.variations || [],
    };
  }
  async function syncPublishedGame(g) {
    if (!g || !g.publicId || !g.ownerToken) return;
    const response = await fetch("/api/public-games/" + encodeURIComponent(g.publicId), {
      method: "PUT",
      headers: { "content-type": "application/json", "x-game-owner-token": g.ownerToken },
      body: JSON.stringify({ game: publicGamePayload(g) }),
    });
    const data = await response.json().catch(() => ({ error: "Invalid server response." }));
    if (!response.ok) throw new Error(data.error || "Could not update public game.");
    if (reviewGame && reviewGame.id === g.id)
      $("publishStatus").textContent =
        "Published · " + location.origin + "/game.html?id=" + g.publicId;
  }
  async function unpublishCurrentGame() {
    if (!reviewGame || !reviewGame.publicId || !reviewGame.ownerToken) return;
    const button = $("unpublishGame");
    if (
      !confirm(
        "Unpublish this game? Its public replay will be deleted from the server, and its share link will stop working."
      )
    )
      return;
    button.disabled = true;
    $("publishStatus").textContent = "Unpublishing game…";
    try {
      const response = await fetch("/api/public-games/" + encodeURIComponent(reviewGame.publicId), {
        method: "DELETE",
        headers: { "x-game-owner-token": reviewGame.ownerToken },
      });
      const data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (!response.ok) throw new Error(data.error || "Could not unpublish game.");
      const all = getSaved(),
        idx = all.findIndex((g) => g.id === reviewGame.id);
      if (idx >= 0) {
        delete all[idx].publicId;
        delete all[idx].ownerToken;
        setSaved(all);
        reviewGame = all[idx];
      }
      $("publishStatus").textContent =
        "Unpublished. The public replay has been deleted from the server.";
      $("publishGame").textContent = "Publish game";
      $("publishGame").onclick = publishCurrentGame;
      button.classList.add("hidden");
      toast("Public game unpublished.");
    } catch (e) {
      $("publishStatus").textContent = "Unpublish failed: " + e.message;
    } finally {
      button.disabled = false;
    }
  }
  async function publishCurrentGame() {
    if (!reviewGame) return;
    const button = $("publishGame"),
      status = $("publishStatus");
    button.disabled = true;
    status.textContent = "Publishing game…";
    try {
      if (!reviewGame.ownerToken) reviewGame.ownerToken = makeOwnerToken();
      const payload = publicGamePayload(reviewGame);
      if (reviewGame.publicId) {
        await syncPublishedGame(reviewGame);
      } else {
        const response = await fetch("/api/public-games", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ownerToken: reviewGame.ownerToken, game: payload }),
        });
        const data = await response.json().catch(() => ({ error: "Invalid server response." }));
        if (!response.ok) throw new Error(data.error || "Could not publish game.");
        reviewGame.publicId = data.id;
      }
      const all = getSaved(),
        idx = all.findIndex((g) => g.id === reviewGame.id);
      if (idx >= 0) {
        all[idx].publicId = reviewGame.publicId;
        all[idx].ownerToken = reviewGame.ownerToken;
        setSaved(all);
        reviewGame = all[idx];
      }
      const link = location.origin + "/game.html?id=" + reviewGame.publicId;
      status.textContent = "Published · " + link;
      button.textContent = "Copy public link";
      button.onclick = async () => {
        try {
          await navigator.clipboard.writeText(link);
          toast("Public game link copied.");
        } catch {
          prompt("Copy this public game link:", link);
        }
      };
      await syncPublishedGame(reviewGame);
    } catch (e) {
      status.textContent = "Publish failed: " + e.message;
      button.textContent = "Publish game";
    } finally {
      button.disabled = false;
    }
  }

  async function renderPublishedGames() {
    const box = $("publishedGames");
    if (!box) return;
    box.innerHTML = '<div class="empty">Loading published games…</div>';
    try {
      const response = await fetch("/api/public-games", { credentials: "same-origin" });
      const data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (!response.ok) throw new Error(data.error || "Could not load published games.");
      const games = Array.isArray(data.games) ? data.games : [];
      const visibleGames = publishedFavoritesOnly ? games.filter((g) => g.favorited) : games;
      box.innerHTML = "";
      if (!visibleGames.length) {
        box.innerHTML = publishedFavoritesOnly
          ? '<div class="empty">You have not favorited any published games.</div>'
          : '<div class="empty">No games have been published yet.</div>';
        return;
      }
      visibleGames.forEach((g) => {
        const card = document.createElement("div");
        card.className = "published-item";
        const info = document.createElement("div"),
          title = document.createElement("strong"),
          meta = document.createElement("small"),
          stats = document.createElement("small");
        title.textContent = g.name || (g.white || "White") + " vs " + (g.black || "Black");
        meta.textContent =
          (g.white || "White") +
          " vs " +
          (g.black || "Black") +
          " · " +
          (g.result || "*") +
          " · " +
          (g.moves || 0) +
          " plies";
        stats.textContent =
          "Published by " +
          (g.publisher || "Guest") +
          " · " +
          new Date(g.createdAt || Date.now()).toLocaleDateString() +
          " · " +
          (g.likes || 0) +
          " likes";
        info.append(title, meta, stats);
        const view = document.createElement("button");
        view.className = "btn secondary";
        view.textContent = "View game";
        view.onclick = () => loadPublishedGame(g.id);
        card.append(info, view);
        box.appendChild(card);
      });
    } catch (error) {
      box.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Could not load published games: " + error.message;
      box.appendChild(empty);
    }
  }
  async function renderOngoingGames() {
    const box = $("ongoingGames");
    if (!box) return;
    box.innerHTML = '<div class="empty">Loading ongoing games…</div>';
    try {
      const filter = $("ongoingFilter").value,
        sort = $("ongoingSort").value,
        response = await fetch(
          "/api/ongoing-games?type=" +
            encodeURIComponent(filter) +
            "&sort=" +
            encodeURIComponent(sort),
          { cache: "no-store" }
        ),
        data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (!response.ok) throw new Error(data.error || "Could not load ongoing games.");
      const games = Array.isArray(data.games) ? data.games : [];
      box.innerHTML = "";
      if (!games.length) {
        box.innerHTML = '<div class="empty">No games match these filters.</div>';
        return;
      }
      games.forEach((g) => {
        const card = document.createElement("div");
        card.className = "published-item";
        const info = document.createElement("div"),
          title = document.createElement("strong"),
          meta = document.createElement("small"),
          stats = document.createElement("small"),
          watchers = document.createElement("small");
        title.textContent =
          (g.white || "White") +
          " (" +
          g.whiteElo +
          ") vs " +
          (g.black || "Black") +
          " (" +
          g.blackElo +
          ")";
        meta.textContent =
          (g.rated ? "Ranked" : "Unranked") +
          " · " +
          (g.timeControl || "Infinite") +
          " · " +
          (g.status === "matched" ? "Starting" : "In progress");
        stats.textContent = "Combined rating: " + (g.whiteElo + g.blackElo);
        watchers.textContent = "Watching: " + g.spectators;
        info.append(title, meta, stats, watchers);
        const view = document.createElement("button");
        view.className = "btn secondary";
        view.textContent = "Spectate";
        view.onclick = () => watchMatch(g.id);
        card.append(info, view);
        box.appendChild(card);
      });
    } catch (error) {
      box.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Could not load ongoing games: " + error.message;
      box.appendChild(empty);
    }
  }
  function formatSpectateClock(ms) {
    ms = Math.max(0, ms || 0);
    const t = Math.ceil(ms / 1000);
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  }
  async function updateSpectatedGame() {
    if (!spectateMatchId) return;
    try {
      await fetch("/api/matches/" + encodeURIComponent(spectateMatchId) + "/spectator-presence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ viewerId: spectatorViewerId }),
      });
      const response = await fetch(
          "/api/matches/" + encodeURIComponent(spectateMatchId) + "/spectate",
          { cache: "no-store" }
        ),
        data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (!response.ok) throw new Error(data.error || "Could not load live game.");
      const g = data.game || data,
        cg = new Chess(g.fen);
      renderBoard(
        $("spectateBoard"),
        cg,
        false,
        g.moves?.length ? g.moves[g.moves.length - 1] : null,
        null
      );
      $("spectateStatus").textContent =
        g.status === "finished"
          ? "Finished · " +
            (g.result === "draw" ? "Draw" : g.result === "white" ? "White wins" : "Black wins") +
            " · " +
            (g.reason || "")
          : (g.turn === "white" ? "White" : "Black") + " to move";
      $("spectateWhiteClock").textContent = formatSpectateClock(g.clocks?.white);
      $("spectateBlackClock").textContent = formatSpectateClock(g.clocks?.black);
      const rows = [];
      for (let i = 0; i < (g.moves || []).length; i += 2)
        rows.push(
          "<span>" +
            (Math.floor(i / 2) + 1) +
            '.</span><span class="move">' +
            (g.moves[i]?.san || "") +
            '</span><span class="move">' +
            (g.moves[i + 1]?.san || "") +
            "</span>"
        );
      $("spectateMoves").innerHTML = rows.join("");
      if (g.status === "finished") {
        clearInterval(spectateTimer);
        spectateTimer = null;
        fetch("/api/matches/" + encodeURIComponent(spectateMatchId) + "/spectator-presence", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ viewerId: spectatorViewerId }),
        });
      }
    } catch (e) {
      $("spectateStatus").textContent = "Live update failed: " + e.message;
    }
  }
  async function watchMatch(id) {
    if (spectateMatchId && spectateMatchId !== id)
      fetch("/api/matches/" + encodeURIComponent(spectateMatchId) + "/spectator-presence", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ viewerId: spectatorViewerId }),
      });
    clearInterval(spectateTimer);
    spectateMatchId = id;
    show("spectate");
    $("spectateStatus").textContent = "Connecting…";
    try {
      const list = await fetch("/api/ongoing-games", { cache: "no-store" }),
        payload = await list.json(),
        m = (payload.games || []).find((g) => g.id === id);
      if (m) {
        $("spectateTitle").textContent = m.white + " vs " + m.black;
        $("spectateWhite").textContent = m.white;
        $("spectateBlack").textContent = m.black;
        $("spectateWhiteElo").textContent = m.whiteElo;
        $("spectateBlackElo").textContent = m.blackElo;
      }
      await updateSpectatedGame();
      if (spectateMatchId && spectateTimer === null)
        spectateTimer = setInterval(updateSpectatedGame, 1500);
    } catch (e) {
      $("spectateStatus").textContent = "Could not connect: " + e.message;
    }
  }
  function closeSpectate() {
    if (spectateMatchId)
      fetch("/api/matches/" + encodeURIComponent(spectateMatchId) + "/spectator-presence", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ viewerId: spectatorViewerId }),
      });
    clearInterval(spectateTimer);
    spectateTimer = null;
    spectateMatchId = null;
    show("ongoing");
    renderOngoingGames();
  }
  async function loadPublishedGame(id) {
    try {
      const response = await fetch("/api/public-games/" + encodeURIComponent(id), {
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (!response.ok) throw new Error(data.error || "Could not load this game.");
      const record = data.game;
      if (!record || !Array.isArray(record.moves))
        throw new Error("This published game is invalid.");
      record.id = "public-" + id;
      record.publicId = id;
      record.publisher = data.publisher || "Guest";
      record.likes = data.likes || 0;
      record.liked = !!data.liked;
      record.favorited = !!data.favorited;
      window.__chessitePublicRecord = record;
      openReview(record.id, true);
    } catch (error) {
      toast("Could not open game: " + error.message);
    }
  }
  function refreshPublicGameActions() {
    const panel = $("publicGameActions"),
      meta = $("publicGameMeta");
    if (!panel) return;
    const isPublic = !!(
      reviewGame &&
      reviewGame.publicId &&
      !getSaved().some((g) => g.id === reviewGame.id)
    );
    panel.classList.toggle("hidden", !isPublic);
    $("publishGame").classList.toggle("hidden", isPublic);
    $("unpublishGame").classList.toggle(
      "hidden",
      isPublic || !reviewGame?.publicId || !reviewGame?.ownerToken
    );
    if (!isPublic) {
      meta.textContent = "";
      return;
    }
    meta.textContent =
      "Published by " +
      (reviewGame.publisher || "Guest") +
      " · " +
      (reviewGame.likes || 0) +
      " likes";
    $("likePublicGame").textContent =
      (reviewGame.liked ? "Unlike" : "Like") + " · " + (reviewGame.likes || 0);
    $("favoritePublicGame").textContent = reviewGame.favorited ? "Favorited" : "Favorite";
    const alreadySaved = getSaved().some((g) => g.sourcePublicId === reviewGame.publicId);
    $("savePublicGame").textContent = alreadySaved ? "Saved to your library" : "Save to my library";
    $("savePublicGame").disabled = alreadySaved;
  }
  async function setPublicReaction(kind, active) {
    if (!reviewGame?.publicId) return;
    try {
      const response = await fetch(
        "/api/public-games/" + encodeURIComponent(reviewGame.publicId) + "/reaction",
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind, active }),
        }
      );
      const data = await response.json().catch(() => ({ error: "Invalid server response." }));
      if (response.status === 401) {
        toast("Sign in to " + (kind === "like" ? "like" : "favorite") + " published games.");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not update reaction.");
      reviewGame.likes = data.likes || 0;
      reviewGame.liked = !!data.liked;
      reviewGame.favorited = !!data.favorited;
      refreshPublicGameActions();
    } catch (error) {
      toast(error.message);
    }
  }
  function savePublishedGameToLibrary() {
    if (!reviewGame?.publicId) return;
    const all = getSaved();
    if (all.some((g) => g.sourcePublicId === reviewGame.publicId)) {
      toast("This game is already in your library.");
      refreshPublicGameActions();
      return;
    }
    const copy = JSON.parse(JSON.stringify(reviewGame));
    copy.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    copy.sourcePublicId = reviewGame.publicId;
    copy.sourcePublisher = reviewGame.publisher || "Guest";
    copy.mode = "published";
    delete copy.publicId;
    delete copy.ownerToken;
    delete copy.liked;
    delete copy.favorited;
    delete copy.likes;
    delete copy.publisher;
    all.unshift(copy);
    setSaved(all);
    refreshPublicGameActions();
    toast("Game and its analysis saved to your library.");
  }
  function setSaved(a) {
    a.forEach(sanitizeSavedGameAnalysis);
    localStorage.setItem("chessite-games", JSON.stringify(a));
    renderHomeRecent();
    fetch("/api/my-saved-games", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ games: a.slice(0, 300) }),
    }).catch((e) => console.warn("Could not sync saved games:", e));
  }
  function saveAnalysis(id, data) {
    const a = getSaved(),
      g = a.find((x) => x.id === id);
    if (g) {
      g.analysis = data;
      setSaved(a);
      if (reviewGame) reviewGame = g;
      if (g.publicId && g.ownerToken)
        syncPublishedGame(g).catch((e) => console.warn("Could not update public game:", e));
      return;
    }
    if (window.__chessiteAdminRecord && window.__chessiteAdminRecord.id === id) {
      window.__chessiteAdminRecord.analysis = data;
      if (reviewGame && reviewGame.id === id) reviewGame.analysis = data;
    }
  }
  function getLast(g) {
    const h = g.history({ verbose: true });
    return h[h.length - 1] || null;
  }
  function isDeadPosition(g) {
    return g.insufficient_material();
  }
  function isGameOver(g) {
    return g.game_over() || isDeadPosition(g);
  }
  function positionStatus(g) {
    if (manualResult)
      return manualResult === "1-0" ? "White wins by resignation" : "Black wins by resignation";
    if (g.in_checkmate()) return (g.turn() === "w" ? "Black" : "White") + " wins by checkmate";
    if (g.in_stalemate()) return "Draw by stalemate";
    if (g.in_threefold_repetition()) return "Draw by repetition";
    if (isDeadPosition(g)) return "Draw by insufficient material";
    if (g.in_draw()) return "Draw";
    return (g.turn() === "w" ? "White" : "Black") + " to move" + (g.in_check() ? " · Check" : "");
  }
  function isHumanTurn() {
    return mode !== "bots" && (mode !== "bot" || game.turn() !== botSide);
  }
  function orderedSquares() {
    let a = [];
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) a.push("abcdefgh"[f] + (8 - r));
    return flipped ? a.reverse() : a;
  }
  function captureBoardPieces(target) {
    return Array.from(target.querySelectorAll(".square .piece")).map((piece) => ({
      src: piece.src,
      square: piece.parentElement.dataset.square,
      rect: piece.getBoundingClientRect(),
      clone: piece.cloneNode(true),
    }));
  }
  function animateBoardPieces(target, previous, last) {
    const movement = localStorage.getItem("chessite-piece-movement") || "medium";
    if (movement === "none" || !previous.length || !last || !last.from || !last.to) return;
    const old = previous.find((piece) => piece.square === last.from);
    const piece = target.querySelector('.square[data-square="' + last.to + '"] .piece');
    if (!old || !piece) return;
    const rect = piece.getBoundingClientRect();
    if (!old.rect.width || !old.rect.height || !rect.width || !rect.height) return;
    const duration = movement === "slow" ? 450 : movement === "fast" ? 90 : 230;
    const ghost = old.clone;
    ghost.className = "piece-transition-ghost";
    ghost.style.left = old.rect.left + "px";
    ghost.style.top = old.rect.top + "px";
    ghost.style.width = old.rect.width + "px";
    ghost.style.height = old.rect.height + "px";
    ghost.style.transition = "none";
    document.body.appendChild(ghost);
    piece.style.opacity = "0";
    void ghost.offsetWidth;
    ghost.style.transition = "transform " + duration + "ms cubic-bezier(.2,.75,.25,1)";
    ghost.style.transform =
      "translate(" +
      (rect.left - old.rect.left) +
      "px," +
      (rect.top - old.rect.top) +
      "px) scale(" +
      rect.width / old.rect.width +
      "," +
      rect.height / old.rect.height +
      ")";
    const finish = () => {
      ghost.remove();
      if (piece.isConnected) piece.style.opacity = "";
    };
    ghost.addEventListener("transitionend", finish, { once: true });
    setTimeout(finish, duration + 80);
    const castle =
      typeof last.flags === "string" && (last.flags.includes("k") || last.flags.includes("q"));
    if (castle) {
      const rank = last.to[1];
      const rookFrom = last.flags.includes("k") ? "h" + rank : "a" + rank;
      const rookTo = last.flags.includes("k") ? "f" + rank : "d" + rank;
      const oldRook = previous.find((item) => item.square === rookFrom);
      const rook = target.querySelector('.square[data-square="' + rookTo + '"] .piece');
      if (oldRook && rook) {
        const rookRect = rook.getBoundingClientRect();
        const rookGhost = oldRook.clone;
        rookGhost.className = "piece-transition-ghost";
        rookGhost.style.left = oldRook.rect.left + "px";
        rookGhost.style.top = oldRook.rect.top + "px";
        rookGhost.style.width = oldRook.rect.width + "px";
        rookGhost.style.height = oldRook.rect.height + "px";
        rookGhost.style.transition = "none";
        document.body.appendChild(rookGhost);
        rook.style.opacity = "0";
        void rookGhost.offsetWidth;
        rookGhost.style.transition = "transform " + duration + "ms cubic-bezier(.2,.75,.25,1)";
        rookGhost.style.transform =
          "translate(" +
          (rookRect.left - oldRook.rect.left) +
          "px," +
          (rookRect.top - oldRook.rect.top) +
          "px) scale(" +
          rookRect.width / oldRook.rect.width +
          "," +
          rookRect.height / oldRook.rect.height +
          ")";
        const finishRook = () => {
          rookGhost.remove();
          if (rook.isConnected) rook.style.opacity = "";
        };
        rookGhost.addEventListener("transitionend", finishRook, { once: true });
        setTimeout(finishRook, duration + 80);
      }
    }
  }
  function renderBoard(target, g, interactive, last, ratingTag) {
    target.oncontextmenu = (e) => {
      const square = e.target.closest && e.target.closest(".square[data-square]");
      if (
        target.id === "reviewBoard" &&
        !activeVariationId &&
        ratingTag &&
        ratingTag.type === "brilliant" &&
        square &&
        square.dataset.square === ratingTag.square
      ) {
        e.preventDefault();
        exploreBrilliantVariation(reviewPly - 1, reviewResults[reviewPly - 1]);
        return;
      }
      e.preventDefault();
    };
    target.onpointerdown = (e) => {
      if (e.button === 2) {
        const sq = e.target.closest && e.target.closest(".square[data-square]");
        if (sq) {
          e.preventDefault();
          arrowDrag = { target, from: sq.dataset.square, points: [{ x: e.clientX, y: e.clientY }] };
        }
      }
    };
    const previousPieces = target.id === "reviewBoard" ? captureBoardPieces(target) : [];
    target.innerHTML = "";
    const opts = interactive && selected ? g.moves({ square: selected, verbose: true }) : [],
      targets = opts.map((m) => m.to),
      checkedKing =
        target.id === "board" && g.in_check()
          ? g
              .board()
              .flatMap((row, ri) =>
                row.map((piece, fi) =>
                  piece && piece.type === "k" && piece.color === g.turn()
                    ? "abcdefgh"[fi] + (8 - ri)
                    : null
                )
              )
              .find(Boolean)
          : null;
    if (target.id === "board" && !checkedKing) lastRattledCheck = null;
    orderedSquares().forEach((sq) => {
      const f = "abcdefgh".indexOf(sq[0]),
        r = 8 - Number(sq[1]),
        p = g.get(sq),
        el = document.createElement("button");
      el.type = "button";
      el.dataset.square = sq;
      el.className = "square " + ((f + r) % 2 === 0 ? "light" : "dark");
      if (
        sq === checkedKing &&
        localStorage.getItem("chessite-king-rattling") === "true" &&
        lastRattledCheck !== checkedKing
      ) {
        el.classList.add("in-check");
        lastRattledCheck = checkedKing;
      }
      if (document.documentElement.dataset.boardStyle === "rgb")
        el.style.animationDelay = "-" + (Date.now() % 12000) / 1000 + "s";
      if (selected === sq) el.classList.add("selected");
      const circles = target.id === "reviewBoard" ? reviewCircles : gameCircles;
      if (circles.includes(sq)) el.classList.add("circle-highlight");
      if (last && (last.from === sq || last.to === sq)) {
        el.classList.add("last");
      }
      const queued = target.id === "board" ? pendingPremoves : [],
        queuedFrom = queued.some((m) => m.from === sq),
        queuedTo = queued.filter((m) => m.to === sq);
      if (queuedFrom) el.classList.add("premove-origin");
      if (queuedTo.length) el.classList.add("premove-destination");
      if (targets.includes(sq)) el.classList.add(p ? "capture" : "legal");
      if (p) {
        const x = document.createElement("img");
        x.className = "piece";
        if (queuedFrom) x.style.opacity = "0";
        x.src = pieceAsset(p.color, p.type);
        x.alt =
          (p.color === "w" ? "White " : "Black ") +
          { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" }[p.type];
        x.draggable = false;
        el.appendChild(x);
      }
      if (queuedTo.length) {
        queuedTo.forEach((m) => {
          const qp = g.get(m.from);
          if (qp) {
            const ghost = document.createElement("img");
            ghost.className = "premove-piece";
            ghost.src = pieceAsset(qp.color, qp.type);
            ghost.alt = "Queued premove";
            el.appendChild(ghost);
          }
        });
      }
      if ((!flipped && f === 0) || (flipped && f === 7)) {
        const x = document.createElement("span");
        x.className = "coords rank";
        x.textContent = sq[1];
        el.appendChild(x);
      }
      if ((!flipped && r === 7) || (flipped && r === 0)) {
        const x = document.createElement("span");
        x.className = "coords file";
        x.textContent = sq[0];
        el.appendChild(x);
      }
      if (target.id === "reviewBoard" && ratingTag && ratingTag.square === sq) {
        const badge = document.createElement("img");
        badge.className = "move-rating-tag";
        badge.src = ratingTag.asset;
        badge.alt = ratingTag.label;
        badge.title = ratingTag.label;
        el.appendChild(badge);
      }
      if (interactive) {
        el.draggable = false;
        el.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return;
          const piece = g.get(sq);
          if (
            piece &&
            (target.id === "reviewBoard"
              ? piece.color === g.turn() && !!activeVariationId
              : (piece.color === g.turn() && isHumanTurn()) ||
                (mode === "bot" &&
                  g.turn() === botSide &&
                  piece.color === (botSide === "w" ? "b" : "w"))) &&
            !g.game_over()
          ) {
            e.preventDefault();
            dragFrom = sq;
            dragBoardId = target.id;
            try {
              target.setPointerCapture(e.pointerId);
            } catch {}
            const source = el.querySelector(".piece");
            if (source) {
              if (target.id !== "reviewBoard") playSound("select");
              dragSource = source;
              dragGhost = source.cloneNode(true);
              dragGhost.className = "piece-cursor-ghost";
              dragGhost.draggable = false;
              dragGhost.style.left = e.clientX + "px";
              dragGhost.style.top = e.clientY + "px";
              document.body.appendChild(dragGhost);
              source.style.opacity = "0";
            }
            document.body.classList.add("piece-dragging");
          }
        });
        el.addEventListener("click", () =>
          target.id === "reviewBoard" && activeVariationId
            ? clickVariationSquare(sq)
            : clickSquare(sq)
        );
      }
      target.appendChild(el);
    });
    renderArrows(
      target,
      target.id === "reviewBoard"
        ? reviewArrows
        : mode === "puzzle"
          ? puzzleHintArrows.concat(gameArrows)
          : gameArrows
    );
    if (target.id === "reviewBoard") animateBoardPieces(target, previousPieces, last);
  }
  function arrowPoint(square) {
    const file = "abcdefgh".indexOf(square[0]),
      rank = Number(square[1]);
    return flipped ? { x: 7 - file + 0.5, y: rank - 0.5 } : { x: file + 0.5, y: 8 - rank + 0.5 };
  }
  function renderArrows(target, arrows) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "arrow-overlay");
    svg.setAttribute("viewBox", "0 0 8 8");
    svg.innerHTML =
      '<defs><marker id="chessArrowHead" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L5,2.5 L0,5 Z" fill="#8ab4f8"/></marker></defs>';
    arrows.forEach((a) => {
      const p1 = arrowPoint(a.from),
        p2 = arrowPoint(a.to),
        df = Math.abs(a.from.charCodeAt(0) - a.to.charCodeAt(0)),
        dr = Math.abs(Number(a.from[1]) - Number(a.to[1]));
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const knight = (df === 1 && dr === 2) || (df === 2 && dr === 1),
        bend = a.bend === "v" ? { x: p1.x, y: p2.y } : { x: p2.x, y: p1.y };
      const d = knight
        ? "M" + p1.x + "," + p1.y + " L" + bend.x + "," + bend.y + " L" + p2.x + "," + p2.y
        : "M" + p1.x + "," + p1.y + " L" + p2.x + "," + p2.y;
      path.setAttribute("d", d);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#8ab4f8");
      path.setAttribute("stroke-width", ".13");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("marker-end", "url(#chessArrowHead)");
      path.setAttribute("opacity", ".88");
      svg.appendChild(path);
    });
    target.appendChild(svg);
  }
  function renderMaterial() {
    const history = game.history({ verbose: true }),
      captured = { w: [], b: [] },
      score = { w: 0, b: 0 },
      values = { p: 1, n: 3, b: 3, r: 5, q: 9 },
      asset = { p: 1, n: 2, b: 3, r: 4, q: 5 };
    history.forEach((m) => {
      if (!m.captured) return;
      const capturer = m.color;
      captured[capturer].push(m.captured);
      score[capturer] += values[m.captured] || 0;
    });
    for (const color of ["w", "b"]) {
      const box = $(color === "w" ? "whiteMaterial" : "blackMaterial");
      box.innerHTML = "";
      captured[color].sort((a, b) => (values[b] || 0) - (values[a] || 0));
      captured[color].forEach((type) => {
        const img = document.createElement("img");
        img.src = pieceAsset(color === "w" ? "b" : "w", type);
        img.alt = "Captured " + type;
        img.title = "Captured " + type;
        box.appendChild(img);
      });
      const lead = score[color] - score[color === "w" ? "b" : "w"];
      if (lead > 0) {
        const amount = document.createElement("span");
        amount.className = "material-score";
        amount.textContent = "+" + lead;
        box.appendChild(amount);
      }
    }
  }

  const OPENING_BOOK = [
    {
      name: "Italian Game",
      eco: "C50",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "c2c3", "g8f6", "d2d4", "e5d4"],
    },
    {
      name: "Giuoco Piano",
      eco: "C50",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "d2d3", "g8f6", "c2c3", "d7d6"],
    },
    {
      name: "Evans Gambit",
      eco: "C51",
      moves: [
        "e2e4",
        "e7e5",
        "g1f3",
        "b8c6",
        "f1c4",
        "f8c5",
        "b2b4",
        "c5b4",
        "c2c3",
        "b4a5",
        "d2d4",
      ],
    },
    {
      name: "Ruy Lopez",
      eco: "C60",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7"],
    },
    {
      name: "Berlin Defense",
      eco: "C65",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "g8f6", "e1g1", "f6e4", "d2d4", "e4d6"],
    },
    {
      name: "Sicilian Defense",
      eco: "B20",
      moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3"],
    },
    {
      name: "Najdorf Sicilian",
      eco: "B90",
      moves: [
        "e2e4",
        "c7c5",
        "g1f3",
        "d7d6",
        "d2d4",
        "c5d4",
        "f3d4",
        "g8f6",
        "b1c3",
        "a7a6",
        "c1e3",
      ],
    },
    {
      name: "Dragon Sicilian",
      eco: "B70",
      moves: [
        "e2e4",
        "c7c5",
        "g1f3",
        "d7d6",
        "d2d4",
        "c5d4",
        "f3d4",
        "g8f6",
        "b1c3",
        "g7g6",
        "c1e3",
      ],
    },
    {
      name: "French Defense",
      eco: "C00",
      moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "g8f6", "e4e5", "f6d7"],
    },
    {
      name: "Caro-Kann Defense",
      eco: "B10",
      moves: ["e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5"],
    },
    {
      name: "Advance Caro-Kann",
      eco: "B12",
      moves: ["e2e4", "c7c6", "d2d4", "d7d5", "e4e5", "c8f5", "g1f3", "e7e6"],
    },
    {
      name: "Scandinavian Defense",
      eco: "B01",
      moves: ["e2e4", "d7d5", "e4d5", "d8d5", "b1c3", "d5a5", "d2d4"],
    },
    {
      name: "Pirc Defense",
      eco: "B07",
      moves: ["e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6", "g1f3", "f8g7"],
    },
    {
      name: "Alekhine Defense",
      eco: "B02",
      moves: ["e2e4", "g8f6", "e4e5", "f6d5", "d2d4", "d7d6", "g1f3"],
    },
    { name: "Vienna Game", eco: "C25", moves: ["e2e4", "e7e5", "b1c3", "g8f6", "f2f4"] },
    {
      name: "Scotch Game",
      eco: "C45",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "d2d4", "e5d4", "f3d4", "g8f6"],
    },
    {
      name: "Four Knights Game",
      eco: "C46",
      moves: ["e2e4", "e7e5", "g1f3", "b8c6", "b1c3", "g8f6", "f1b5"],
    },
    {
      name: "Petrov Defense",
      eco: "C42",
      moves: ["e2e4", "e7e5", "g1f3", "g8f6", "f3e5", "d7d6", "e5f3", "f6e4"],
    },
    {
      name: "Philidor Defense",
      eco: "C41",
      moves: ["e2e4", "e7e5", "g1f3", "d7d6", "d2d4", "g8f6"],
    },
    { name: "King's Gambit", eco: "C30", moves: ["e2e4", "e7e5", "f2f4", "e5f4", "g1f3", "g7g5"] },
    {
      name: "Danish Gambit",
      eco: "C21",
      moves: ["e2e4", "e7e5", "d2d4", "e5d4", "c2c3", "d4c3", "f1c4"],
    },
    {
      name: "Queen's Gambit",
      eco: "D06",
      moves: ["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "c1g5"],
    },
    {
      name: "Queen's Gambit Declined",
      eco: "D30",
      moves: ["d2d4", "d7d5", "c2c4", "e7e6", "g1f3", "g8f6", "b1c3", "f8e7"],
    },
    {
      name: "Slav Defense",
      eco: "D10",
      moves: ["d2d4", "d7d5", "c2c4", "c7c6", "g1f3", "g8f6", "b1c3", "d5c4"],
    },
    {
      name: "Semi-Slav Defense",
      eco: "D43",
      moves: ["d2d4", "d7d5", "c2c4", "c7c6", "g1f3", "g8f6", "b1c3", "e7e6"],
    },
    {
      name: "King's Indian Defense",
      eco: "E60",
      moves: ["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6"],
    },
    {
      name: "Nimzo-Indian Defense",
      eco: "E20",
      moves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4", "e2e3"],
    },
    {
      name: "Grünfeld Defense",
      eco: "D70",
      moves: ["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "d7d5", "c4d5", "f6d5"],
    },
    {
      name: "Catalan Opening",
      eco: "E00",
      moves: ["d2d4", "g8f6", "c2c4", "e7e6", "g2g3", "d7d5", "f1g2"],
    },
    {
      name: "London System",
      eco: "D02",
      moves: ["d2d4", "d7d5", "c1f4", "g8f6", "e2e3", "c7c5", "c2c3"],
    },
    {
      name: "English Opening",
      eco: "A10",
      moves: ["c2c4", "e7e5", "b1c3", "g8f6", "g2g3", "d7d5"],
    },
    { name: "Réti Opening", eco: "A04", moves: ["g1f3", "d7d5", "c2c4", "e7e6", "g2g3"] },
    { name: "Dutch Defense", eco: "A80", moves: ["d2d4", "f7f5", "c2c4", "g8f6", "g1f3", "e7e6"] },
    { name: "Modern Defense", eco: "B06", moves: ["e2e4", "g7g6", "d2d4", "f8g7", "b1c3", "d7d6"] },
  ];
  const HISTORICAL_BOT_OPENINGS = {
    magnus: [
      {
        name: "English Opening",
        moves: [
          "c2c4",
          "e7e5",
          "b1c3",
          "g8f6",
          "g2g3",
          "d7d5",
          "c4d5",
          "f6d5",
          "f1g2",
          "d5b6",
          "g1f3",
          "b8c6",
          "e1g1",
          "f8e7",
        ],
      },
      {
        name: "Catalan Opening",
        moves: [
          "d2d4",
          "g8f6",
          "c2c4",
          "e7e6",
          "g2g3",
          "d7d5",
          "f1g2",
          "f8e7",
          "g1f3",
          "e8g8",
          "e1g1",
        ],
      },
      {
        name: "Ruy Lopez",
        moves: [
          "e2e4",
          "e7e5",
          "g1f3",
          "b8c6",
          "f1b5",
          "a7a6",
          "b5a4",
          "g8f6",
          "e1g1",
          "f8e7",
          "f1e1",
          "b7b5",
          "a4b3",
          "d7d6",
        ],
      },
      {
        name: "Sveshnikov Sicilian",
        moves: ["e2e4", "c7c5", "g1f3", "b8c6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "e7e5"],
      },
      {
        name: "Caro-Kann Defense",
        moves: ["e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5", "e4g3", "f5g6"],
      },
    ],
    fischer: [
      {
        name: "Ruy Lopez",
        moves: [
          "e2e4",
          "e7e5",
          "g1f3",
          "b8c6",
          "f1b5",
          "a7a6",
          "b5a4",
          "g8f6",
          "e1g1",
          "f8e7",
          "f1e1",
          "b7b5",
          "a4b3",
          "d7d6",
        ],
      },
      {
        name: "King's Indian Attack",
        moves: [
          "g1f3",
          "d7d5",
          "g2g3",
          "g8f6",
          "f1g2",
          "e7e6",
          "e1g1",
          "f8e7",
          "d2d3",
          "e8g8",
          "b1d2",
        ],
      },
      {
        name: "Najdorf Sicilian",
        moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"],
      },
      {
        name: "King's Indian Defense",
        moves: [
          "d2d4",
          "g8f6",
          "c2c4",
          "g7g6",
          "b1c3",
          "f8g7",
          "e2e4",
          "d7d6",
          "g1f3",
          "e8g8",
          "f1e2",
          "e7e5",
        ],
      },
      {
        name: "Grunfeld Defense",
        moves: [
          "d2d4",
          "g8f6",
          "c2c4",
          "g7g6",
          "b1c3",
          "d7d5",
          "c4d5",
          "f6d5",
          "e2e4",
          "d5c3",
          "b2c3",
          "f8g7",
        ],
      },
      {
        name: "Nimzo-Indian Defense",
        moves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4", "e2e3", "e8g8", "f1d3", "d7d5"],
      },
    ],
    levy: [
      {
        name: "Trompowsky Attack",
        moves: ["d2d4", "g8f6", "c1g5", "e7e6", "e2e4", "h7h6", "g5f6", "d8f6"],
      },
      {
        name: "London System",
        moves: ["d2d4", "d7d5", "c1f4", "g8f6", "e2e3", "c7c5", "c2c3", "b8c6", "b1d2"],
      },
      {
        name: "Caro-Kann Defense",
        moves: ["e2e4", "c7c6", "d2d4", "d7d5", "b1c3", "d5e4", "c3e4", "c8f5", "e4g3", "f5g6"],
      },
      {
        name: "French Defense",
        moves: ["e2e4", "e7e6", "d2d4", "d7d5", "b1c3", "g8f6", "c1g5", "f8e7"],
      },
    ],
    hikaru: [
      {
        name: "Reti Opening",
        moves: ["g1f3", "d7d5", "g2g3", "g8f6", "f1g2", "g7g6", "e1g1", "f8g7"],
      },
      {
        name: "Nimzo-Larsen Attack",
        moves: ["b2b3", "e7e5", "c1b2", "b8c6", "e2e3", "g8f6", "f1b5"],
      },
      {
        name: "Ruy Lopez",
        moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "g8f6", "e1g1", "f6e4", "d2d4", "e4d6"],
      },
      {
        name: "Sicilian Defense",
        moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"],
      },
      {
        name: "Queen's Gambit Declined",
        moves: ["d2d4", "g8f6", "c2c4", "e7e6", "g1f3", "d7d5", "b1c3", "f8e7"],
      },
      {
        name: "Modern Defense",
        moves: ["e2e4", "g7g6", "d2d4", "f8g7", "b1c3", "d7d6", "g1f3", "a7a6"],
      },
    ],
    gukesh: [
      {
        name: "Queen's Gambit Declined",
        moves: ["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6", "g1f3", "f8e7"],
      },
      {
        name: "English Opening",
        moves: ["c2c4", "g8f6", "b1c3", "e7e6", "g2g3", "d7d5", "c4d5", "e6d5"],
      },
      {
        name: "Sicilian Defense",
        moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"],
      },
      {
        name: "King's Indian Defense",
        moves: ["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6", "g1f3", "e8g8"],
      },
      {
        name: "Nimzo-Indian Defense",
        moves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3", "f8b4", "e2e3", "e8g8"],
      },
    ],
    tushi: [
      {
        name: "Jobava London",
        moves: [
          "d2d4",
          "d7d5",
          "b1c3",
          "g8f6",
          "c1f4",
          "c7c6",
          "e2e3",
          "c8f5",
          "f1d3",
          "f5d3",
          "d1d3",
        ],
      },
      {
        name: "London System",
        moves: ["d2d4", "d7d5", "c1f4", "g8f6", "e2e3", "c7c5", "c2c3", "b8c6", "b1d2"],
      },
      {
        name: "Alien Gambit",
        moves: [
          "e2e4",
          "c7c6",
          "d2d4",
          "d7d5",
          "b1c3",
          "d5e4",
          "c3e4",
          "g8f6",
          "e4g5",
          "h7h6",
          "g5f7",
        ],
      },
      {
        name: "Elephant Gambit",
        moves: ["e2e4", "e7e5", "g1f3", "d7d5", "e4d5", "e5e4", "d2d4", "g8f6"],
      },
      {
        name: "Englund Gambit",
        moves: ["d2d4", "e7e5", "d4e5", "b8c6", "g1f3", "d8e7", "c1f4", "g7g5"],
      },
      {
        name: "Sicilian Defense",
        moves: ["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"],
      },
      {
        name: "Pirc Defense",
        moves: ["e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6", "c1e3", "f8g7", "d1d2", "e8g8"],
      },
      {
        name: "Dutch Defense",
        moves: ["d2d4", "f7f5", "c2c4", "g8f6", "g1f3", "e7e6", "g2g3", "f8e7"],
      },
      {
        name: "Wing Gambit",
        moves: ["e2e4", "c7c5", "b2b4", "c5b4", "a2a3", "b4a3", "b1a3", "b8c6"],
      },
    ],
    witty: [
      {
        name: "Alien Gambit",
        moves: [
          "e2e4",
          "c7c6",
          "d2d4",
          "d7d5",
          "b1c3",
          "d5e4",
          "c3e4",
          "g8f6",
          "e4g5",
          "h7h6",
          "g5f7",
        ],
      },
      {
        name: "Martian Gambit",
        moves: [
          "e2e4",
          "c7c6",
          "d2d4",
          "d7d5",
          "b1c3",
          "d5e4",
          "c3e4",
          "c8f5",
          "e4g5",
          "f5g6",
          "g1f3",
          "h7h6",
          "g5e6",
        ],
      },
      {
        name: "Elephant Gambit",
        moves: ["e2e4", "e7e5", "g1f3", "d7d5", "e4d5", "e5e4", "d1e2", "g8f6"],
      },
      { name: "Englund Gambit", moves: ["d2d4", "e7e5", "d4e5", "b8c6", "g1f3", "d8e7"] },
      {
        name: "Danish Gambit",
        moves: ["e2e4", "e7e5", "d2d4", "e5d4", "c2c3", "d4c3", "f1c4", "c3b2", "c1b2"],
      },
      { name: "Scandinavian Gambit", moves: ["e2e4", "d7d5", "e4d5", "g8f6", "d2d4", "c8g4"] },
      {
        name: "Smith-Morra Gambit",
        moves: ["e2e4", "c7c5", "d2d4", "c5d4", "c2c3", "d4c3", "b1c3", "d7d6", "g1f3", "a7a6"],
      },
    ],
  };
  function historicalOpeningMove(personality, moves) {
    const lines = HISTORICAL_BOT_OPENINGS[personality];
    if (!lines || !standardBookStart(startFen)) return null;
    const candidates = [];
    for (const line of lines) {
      if (moves.length >= line.moves.length) continue;
      if (line.moves.slice(0, moves.length).every((m, i) => m === moves[i]))
        candidates.push({ uci: line.moves[moves.length], name: line.name });
    }
    if (!candidates.length) return null;
    const legal = game.moves({ verbose: true }),
      valid = candidates.filter((c) =>
        legal.some((m) => m.from + m.to + (m.promotion || "") === c.uci)
      );
    if (!valid.length) return null;
    return valid[Math.floor(Math.random() * valid.length)].uci;
  }
  function standardBookStart(fen) {
    return (
      String(fen || "")
        .split(/\s+/)
        .slice(0, 4)
        .join(" ") === new Chess().fen().split(/\s+/).slice(0, 4).join(" ")
    );
  }
  function historyUci(moves) {
    return moves.map((m) => m.from + m.to + (m.promotion || ""));
  }
  function openingBookCandidates(uci) {
    if (!standardBookStart(startFen)) return [];
    const found = [];
    for (const entry of OPENING_BOOK) {
      if (uci.length >= entry.moves.length) continue;
      if (entry.moves.slice(0, uci.length).every((m, i) => m === uci[i])) {
        const next = entry.moves[uci.length];
        if (!found.some((x) => x.uci === next)) found.push({ uci: next, entry });
      }
    }
    return found;
  }
  function openingBookMoveAt(moves, index, fen) {
    if (!standardBookStart(fen || new Chess().fen())) return false;
    const uci = historyUci(moves);
    return OPENING_BOOK.some(
      (entry) =>
        index < entry.moves.length && entry.moves.slice(0, index + 1).every((m, i) => m === uci[i])
    );
  }
  function identifyOpening(moves, fen) {
    if (!standardBookStart(fen || new Chess().fen())) return null;
    const uci = historyUci(moves);
    const gambits = [
      { name: "King's Gambit", eco: "C30", moves: ["e2e4", "e7e5", "f2f4"] },
      { name: "Danish Gambit", eco: "C21", moves: ["e2e4", "e7e5", "d2d4", "e5d4", "c2c3"] },
      {
        name: "Evans Gambit",
        eco: "C51",
        moves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "f8c5", "b2b4"],
      },
      {
        name: "Elephant Gambit",
        eco: "C40",
        moves: ["e2e4", "e7e5", "g1f3", "d7d5", "e4d5", "e5e4"],
      },
      { name: "Smith-Morra Gambit", eco: "B21", moves: ["e2e4", "c7c5", "d2d4", "c5d4", "c2c3"] },
      {
        name: "Alien Gambit",
        eco: "B12",
        moves: [
          "e2e4",
          "c7c6",
          "d2d4",
          "d7d5",
          "b1c3",
          "d5e4",
          "c3e4",
          "g8f6",
          "e4g5",
          "h7h6",
          "g5f7",
        ],
      },
      {
        name: "Blackmar-Diemer Gambit",
        eco: "D00",
        moves: ["d2d4", "d7d5", "e2e4", "d5e4", "b1c3"],
      },
      { name: "Queen's Gambit Accepted", eco: "D20", moves: ["d2d4", "d7d5", "c2c4", "d5c4"] },
      { name: "Queen's Gambit Declined", eco: "D30", moves: ["d2d4", "d7d5", "c2c4", "e7e6"] },
      { name: "Queen's Gambit", eco: "D06", moves: ["d2d4", "d7d5", "c2c4"] },
      { name: "Albin Countergambit", eco: "D08", moves: ["d2d4", "d7d5", "c2c4", "e7e5"] },
      { name: "Budapest Gambit", eco: "A52", moves: ["d2d4", "g8f6", "c2c4", "e7e5"] },
      { name: "Englund Gambit", eco: "A40", moves: ["d2d4", "e7e5"] },
      { name: "Benko Gambit", eco: "A57", moves: ["d2d4", "g8f6", "c2c4", "c7c5", "d4d5", "b7b5"] },
    ];
    const gambit = gambits
      .filter(
        (entry) => entry.moves.length <= uci.length && entry.moves.every((m, i) => uci[i] === m)
      )
      .sort((a, b) => b.moves.length - a.moves.length)[0];
    if (gambit) return { ...gambit, matched: gambit.moves.length, complete: false };
    let best = 0,
      names = [];
    for (const entry of OPENING_BOOK) {
      let match = 0;
      while (match < Math.min(uci.length, entry.moves.length) && uci[match] === entry.moves[match])
        match++;
      if (match > best) {
        best = match;
        names = [entry];
      } else if (match === best && match > 0) names.push(entry);
    }
    if (!best) return null;
    const unique = [...new Map(names.map((x) => [x.name, x])).values()];
    const starts = (...line) => line.every((m, i) => uci[i] === m);
    if (starts("e2e4", "e7e5", "g1f3", "b8c6", "f1c4"))
      return { name: "Italian Game", eco: "C50", matched: best, complete: false };
    if (starts("e2e4", "e7e5", "g1f3", "b8c6", "f1b5"))
      return { name: "Ruy Lopez", eco: "C60", matched: best, complete: false };
    if (starts("e2e4", "c7c5"))
      return { name: "Sicilian Defense", eco: "B20", matched: best, complete: false };
    if (starts("d2d4", "d7d5", "c2c4"))
      return { name: "Queen's Gambit", eco: "D06", matched: best, complete: false };
    if (unique.length === 1)
      return { ...unique[0], matched: best, complete: uci.length <= unique[0].moves.length };
    if (unique.every((x) => ["Italian Game", "Giuoco Piano", "Evans Gambit"].includes(x.name)))
      return { name: "Italian Game", eco: "C50", matched: best, complete: false };
    if (uci.length < 4) return null;
    const first = uci[0];
    const family =
      first === "e2e4"
        ? "Open Game"
        : first === "d2d4"
          ? "Queen's Pawn Game"
          : first === "c2c4"
            ? "English Opening"
            : first === "g1f3"
              ? "Réti / Indian Setup"
              : "Opening";
    return { name: family, eco: "", matched: best, complete: false };
  }
  function renderOpeningPanel() {
    const box = $("openingPanel");
    if (!box) return;
    const moves = game.history({ verbose: true }),
      info = identifyOpening(moves, startFen),
      next = openingBookCandidates(historyUci(moves));
    box.innerHTML = "";
    const title = document.createElement("strong"),
      sub = document.createElement("div"),
      foot = document.createElement("div");
    title.textContent = info ? info.name : "Opening not identified";
    sub.className = "opening-eco";
    sub.textContent = info
      ? (info.eco ? info.eco + " · " : "") + info.matched + " book plies matched"
      : "Play a few opening moves to identify the line.";
    foot.className = "opening-next";
    foot.textContent = next.length
      ? "Book continuations: " +
        next
          .slice(0, 4)
          .map((x) => x.uci.slice(0, 2) + "-" + x.uci.slice(2, 4))
          .join(" · ")
      : info
        ? "Out of the built-in book"
        : "Built-in opening book ready";
    box.append(title, sub, foot);
  }
  function chooseOpeningBookMove(personality) {
    const moves = historyUci(game.history({ verbose: true }));
    if (HISTORICAL_BOT_OPENINGS[personality]) {
      const historical = historicalOpeningMove(personality, moves);
      if (historical) return historical;
      return null;
    }
    const candidates = openingBookCandidates(moves);
    if (!candidates.length) return null;
    const elo = botInfo(personality).elo;
    let chance =
      elo >= 2700
        ? 0.98
        : elo >= 2200
          ? 0.92
          : elo >= 1600
            ? 0.82
            : elo >= 1000
              ? 0.68
              : elo >= 600
                ? 0.48
                : elo >= 300
                  ? 0.3
                  : 0.18;
    if (personality === "stockfish") chance = 1;
    if (personality === "blunderfish") chance = 0.08;
    if (personality === "brilliantfish") chance = 0.78;
    if (personality === "fischer") chance = Math.min(1, chance + 0.08);
    if (Math.random() > chance) return null;
    const legal = game.moves({ verbose: true }),
      valid = candidates.filter((c) =>
        legal.some((m) => m.from + m.to + (m.promotion || "") === c.uci)
      );
    if (!valid.length) return null;
    const pick = valid[Math.floor(Math.random() * valid.length)];
    return pick.uci;
  }

  function liveRatingTag(entry, square) {
    const map = {
      Brilliant: ["brilliant", "!!"],
      Great: ["great", "!"],
      Best: ["best", "★"],
      Good: ["good", "✓"],
      Forced: ["forced", "➜"],
      Blunder: ["blunder", "??"],
      Inaccuracy: ["inaccuracy", "?!"],
      Miss: ["miss", "×"],
      Mistake: ["mistake", "?"],
      Book: ["book", "B"],
    };
    const item = entry && map[entry.grade];
    return item ? { type: item[0], symbol: item[1], label: entry.grade, square } : null;
  }
  function renderMoves() {
    renderClocks();
    gameArrows = [];
    const h = game.history({ verbose: true }),
      box = $("moveList");
    box.innerHTML = "";
    for (let i = 0; i < h.length; i += 2) {
      const n = document.createElement("span");
      n.textContent = i / 2 + 1 + ".";
      box.appendChild(n);
      for (let j = i; j < Math.min(i + 2, h.length); j++) {
        const m = document.createElement("span");
        m.className = "move";
        m.textContent = h[j].san;
        m.title = h[j].from + " → " + h[j].to;
        box.appendChild(m);
      }
      if (i + 1 >= h.length) box.appendChild(document.createElement("span"));
    }
    $("gameStatus").textContent = positionStatus(game);
    const halfmoveCount = Number(game.fen().split(" ")[4] || 0),
      remainingHalfmoves = Math.max(0, 100 - halfmoveCount),
      countdown = $("fiftyMoveCountdown");
    if (countdown) {
      countdown.classList.toggle("hidden", mode !== "bots" && startFen === new Chess().fen());
      countdown.textContent =
        remainingHalfmoves === 0
          ? "50-move rule: draw claim available"
          : "50-move rule: " + remainingHalfmoves + " half-moves until claim";
      countdown.classList.toggle("claimable", remainingHalfmoves === 0);
    }
    $("undo").disabled = !h.length;
    $("whiteTurn").textContent = game.turn() === "w" ? "TO MOVE" : "";
    $("blackTurn").textContent = game.turn() === "b" ? "TO MOVE" : "";
    renderMaterial();
    renderOpeningPanel();
    const lastMove = h.length ? h[h.length - 1] : null;
    renderBoard(
      $("board"),
      game,
      isHumanTurn() || (mode === "bot" && game.turn() === botSide && !isGameOver(game)),
      getLast(game),
      null
    );
    renderLiveAnalysis();
  }
  function renderLiveAnalysis() {
    const panel = $("liveAnalysisContent"),
      toggle = $("liveAnalysisToggle");
    if (!panel || !toggle) return;
    if (mode === "puzzle") {
      resetLiveAnalysisForPuzzle();
      return;
    }
    panel.classList.toggle("hidden", !liveAnalysisEnabled);
    $("liveEvalColumn").classList.toggle("hidden", !liveAnalysisEnabled);
    syncLiveEvalBarHeight();
    toggle.textContent = liveAnalysisEnabled ? "Turn off analysis" : "Turn on analysis";
    toggle.setAttribute("aria-pressed", String(liveAnalysisEnabled));
    if (!liveAnalysisEnabled) return;
    const fen = game.fen();
    if (liveAnalysisFen === fen) {
      if (
        liveAnalysisResult &&
        liveAnalysisResult.best &&
        liveAnalysisResult.best !== "(none)" &&
        !$("board").querySelector(".live-analysis-arrow")
      ) {
        const u = liveAnalysisResult.best;
        renderArrows($("board"), [{ from: u.slice(0, 2), to: u.slice(2, 4) }]);
        const arrow = $("board").querySelector(".arrow-overlay:last-child");
        if (arrow) arrow.classList.add("live-analysis-arrow");
      }
      return;
    }
    liveAnalysisResult = null;
    liveAnalysisFen = fen;
    const token = ++liveAnalysisToken;
    $("liveAnalysisStatus").textContent = "Stockfish is analysing…";
    $("liveBestLine").textContent = "Best move: calculating…";
    localPostGameSearch(fen, 16, 1)
      .then((result) => {
        if (token !== liveAnalysisToken || !liveAnalysisEnabled || game.fen() !== fen) return;
        liveAnalysisResult = result;
        const position = new Chess(fen),
          uci = result.best;
        let moveText = "No legal move";
        if (uci && uci !== "(none)" && uci.length >= 4) {
          const move = position.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4] || "q",
          });
          if (move) moveText = move.san + " (" + uci.slice(0, 2) + " → " + uci.slice(2, 4) + ")";
        }
        const score = scoreFromResult(result, position.turn());
        const mate = mateFromResult(result, position.turn());
        const scoreText =
          mate !== null
            ? mate > 0
              ? "M" + mate
              : mate < 0
                ? "−M" + Math.abs(mate)
                : position.turn() === "w"
                  ? "0-1"
                  : "1-0"
            : score === null
              ? "—"
              : score.toFixed(1);
        $("liveEvalScore").textContent = scoreText;
        $("liveAnalysisStatus").textContent = "Stockfish · depth 16";
        $("liveBestLine").textContent = "Best move: " + moveText;
        const terminalResult = mate === 0 ? (position.turn() === "w" ? "0-1" : "1-0") : null;
        $("liveEvalFill").style.height = evaluationBarPercent(score, mate, terminalResult) + "%";
        syncLiveEvalBarHeight();
        const board = $("board");
        const old = board.querySelector(".live-analysis-arrow");
        if (old) old.remove();
        if (uci && uci !== "(none)" && uci.length >= 4) {
          renderArrows(board, [{ from: uci.slice(0, 2), to: uci.slice(2, 4) }]);
          const arrow = board.querySelector(".arrow-overlay:last-child");
          if (arrow) arrow.classList.add("live-analysis-arrow");
        }
      })
      .catch((error) => {
        if (token !== liveAnalysisToken) return;
        $("liveAnalysisStatus").textContent = "Analysis failed";
        $("liveBestLine").textContent =
          error.message || "Stockfish could not analyse this position.";
      });
  }
  function syncLiveEvalBarHeight() {
    const board = $("board"),
      column = $("liveEvalColumn"),
      area = board && board.closest(".game-board-area");
    if (board && column && area) {
      const boardRect = board.getBoundingClientRect(),
        areaRect = area.getBoundingClientRect();
      if (boardRect.height > 0) {
        column.style.height = boardRect.height + "px";
        column.style.marginTop = Math.max(0, boardRect.top - areaRect.top) + "px";
      }
    }
  }
  window.addEventListener("resize", syncLiveEvalBarHeight);
  function legalPremove(from, to) {
    if (!from || !to || from === to) return null;
    const color = mode === "bot" ? (botSide === "w" ? "b" : "w") : game.turn();
    const piece = game.get(from);
    if (!piece || piece.color !== color) return null;
    const parts = game.fen().split(" ");
    parts[1] = color;
    const test = new Chess(parts.join(" "));
    return test.moves({ square: from, verbose: true }).find((m) => m.to === to) || null;
  }
  function clickSquare(sq) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const premoveTurn =
      mode === "bot" && game.turn() === botSide && !isGameOver(game) && !manualResult;
    if (
      (!isHumanTurn() && !premoveTurn) ||
      isGameOver(game) ||
      manualResult ||
      (botBusy && !premoveTurn)
    )
      return;
    const humanColor = mode === "bot" ? (botSide === "w" ? "b" : "w") : game.turn(),
      p = game.get(sq);
    if (selected) {
      if (premoveTurn) {
        if (p && p.color === humanColor) {
          selected = sq;
          playSound("select");
          renderBoard($("board"), game, true, getLast(game));
          return;
        }
        const premove = legalPremove(selected, sq);
        if (!premove) {
          selected = null;
          toast("That premove is illegal.");
          renderBoard($("board"), game, true, getLast(game));
          return;
        }
        pendingPremoves.push({ from: selected, to: sq, promotion: premove.promotion || null });
        selected = null;
        toast("Premove queued.");
        renderBoard($("board"), game, true, getLast(game));
        return;
      }
      const m = game.moves({ square: selected, verbose: true }).find((x) => x.to === sq);
      if (m) {
        if (m.flags.includes("p")) {
          promotion(selected, sq);
          return;
        }
        commitMove(selected, sq);
        return;
      }
    }
    if (p && p.color === humanColor) {
      selected = sq;
      playSound("select");
      renderBoard($("board"), game, true, getLast(game));
      return;
    }
    selected = null;
    renderBoard($("board"), game, true, getLast(game));
  }
  document.addEventListener(
    "dragstart",
    (e) => {
      if (e.target.closest && e.target.closest(".board")) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );
  document.addEventListener("dragover", (e) => {
    if (e.target.closest && e.target.closest(".board")) e.preventDefault();
  });
  document.addEventListener("drop", (e) => {
    if (e.target.closest && e.target.closest(".board")) e.preventDefault();
  });
  window.addEventListener(
    "pointermove",
    (e) => {
      if (arrowDrag) {
        const pts = arrowDrag.points;
        if (pts.length < 120) pts.push({ x: e.clientX, y: e.clientY });
      }
      if (dragGhost) {
        if (e.cancelable) e.preventDefault();
        dragGhost.style.left = e.clientX + "px";
        dragGhost.style.top = e.clientY + "px";
      }
    },
    { passive: false }
  );
  window.addEventListener("pointercancel", () => {
    if (dragSource) {
      dragSource.style.opacity = "";
      dragSource = null;
    }
    if (dragGhost) {
      dragGhost.remove();
      dragGhost = null;
    }
    dragFrom = null;
    dragBoardId = null;
    arrowDrag = null;
    suppressClick = false;
    document.body.classList.remove("piece-dragging");
  });
  window.addEventListener("pointerup", (e) => {
    if ((dragFrom || arrowDrag) && e.cancelable) e.preventDefault();
    if (dragSource) {
      dragSource.style.opacity = "";
      dragSource = null;
    }
    if (dragGhost) {
      dragGhost.remove();
      dragGhost = null;
    }
    document.body.classList.remove("piece-dragging");
    if (arrowDrag) {
      const a = arrowDrag;
      arrowDrag = null;
      const hit = document.elementFromPoint(e.clientX, e.clientY),
        square = hit && hit.closest ? hit.closest(".square[data-square]") : null;
      if (square) {
        const list = a.target.id === "reviewBoard" ? reviewArrows : gameArrows;
        if (square.dataset.square === a.from) {
          const circles = a.target.id === "reviewBoard" ? reviewCircles : gameCircles,
            index = circles.indexOf(a.from);
          if (index >= 0) circles.splice(index, 1);
          else circles.push(a.from);
        } else {
          const rect = a.target.getBoundingClientRect(),
            p1 = arrowPoint(a.from),
            p2 = arrowPoint(square.dataset.square),
            df = Math.abs(a.from.charCodeAt(0) - square.dataset.square.charCodeAt(0)),
            dr = Math.abs(Number(a.from[1]) - Number(square.dataset.square[1])),
            knight = (df === 1 && dr === 2) || (df === 2 && dr === 1);
          let bend = "h";
          if (knight && a.points.length) {
            const corners = [
              { bend: "h", x: p2.x, y: p1.y },
              { bend: "v", x: p1.x, y: p2.y },
            ];
            let best = { bend: "h", distance: Infinity };
            for (const c of corners) {
              const distance = Math.min(
                ...a.points.map((pt) =>
                  Math.hypot(
                    ((pt.x - rect.left) / rect.width) * 8 - c.x,
                    ((pt.y - rect.top) / rect.height) * 8 - c.y
                  )
                )
              );
              if (distance < best.distance) best = { bend: c.bend, distance };
            }
            bend = best.bend;
          }
          const entry = { from: a.from, to: square.dataset.square, bend },
            i = list.findIndex((x) => x.from === entry.from && x.to === entry.to);
          if (i >= 0) list.splice(i, 1);
          else list.push(entry);
        }
        renderBoard(
          a.target,
          a.target.id === "reviewBoard" ? replayAt(reviewPly) : game,
          a.target.id === "board" && isHumanTurn() && !isGameOver(game),
          a.target.id === "reviewBoard" ? getLast(replayAt(reviewPly)) : getLast(game)
        );
      }
      return;
    }
    if (!dragFrom) return;
    const from = dragFrom,
      boardId = dragBoardId;
    dragFrom = null;
    dragBoardId = null;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const square = hit && hit.closest ? hit.closest(".square[data-square]") : null;
    if (!square) {
      if (boardId === "board")
        renderBoard(
          $("board"),
          game,
          isHumanTurn() || (mode === "bot" && game.turn() === botSide && !isGameOver(game)),
          getLast(game),
          null
        );
      else if (boardId === "reviewBoard")
        renderBoard(
          $("reviewBoard"),
          replayAt(reviewPly),
          !!activeVariationId,
          getLast(replayAt(reviewPly)),
          null
        );
      return;
    }
    const to = square.dataset.square;
    if (to === from) return;
    suppressClick = true;
    setTimeout(() => {
      suppressClick = false;
    }, 0);
    if (boardId === "reviewBoard" && activeVariationId) {
      const vg = variationPosition(getVariation(activeVariationId), variationPly);
      const vm = vg.moves({ square: from, verbose: true }).find((m) => m.to === to);
      if (vm) {
        suppressClick = true;
        if (vm.flags.includes("p")) variationPromotion(from, to);
        else playVariationMove(from, to);
      }
      return;
    }
    const legal = game.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (legal && isHumanTurn() && !isGameOver(game) && !manualResult && !botBusy) {
      suppressClick = true;
      if (legal.flags.includes("p")) promotion(from, to);
      else commitMove(from, to);
    } else if (
      mode === "bot" &&
      game.turn() === botSide &&
      !isGameOver(game) &&
      !manualResult &&
      !botBusy &&
      game.get(from) &&
      game.get(from).color === (botSide === "w" ? "b" : "w")
    ) {
      suppressClick = true;
      const premove = legalPremove(from, to);
      if (premove) {
        pendingPremoves.push({ from, to, promotion: premove.promotion || null });
        selected = null;
        toast("Premove queued.");
        renderMoves();
      } else {
        toast("That premove is illegal.");
        renderBoard($("board"), game, true, getLast(game), null);
      }
    } else {
      if (boardId === "board")
        renderBoard(
          $("board"),
          game,
          isHumanTurn() || (mode === "bot" && game.turn() === botSide && !isGameOver(game)),
          getLast(game),
          null
        );
      else if (boardId === "reviewBoard")
        renderBoard(
          $("reviewBoard"),
          replayAt(reviewPly),
          !!activeVariationId,
          getLast(replayAt(reviewPly)),
          null
        );
    }
  });
  function promotion(from, to) {
    $("promotionChoices").innerHTML = "";
    ["q", "r", "b", "n"].forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute(
        "aria-label",
        "Promote to " + { q: "queen", r: "rook", b: "bishop", n: "knight" }[t]
      );
      const piece = document.createElement("img");
      piece.className = "promotion-piece";
      piece.alt = "";
      piece.src = pieceAsset(game.turn() === "w" ? "w" : "b", t);
      b.appendChild(piece);
      b.onclick = () => {
        $("promotion").classList.add("hidden");
        commitMove(from, to, t);
      };
      $("promotionChoices").appendChild(b);
    });
    $("promotion").classList.remove("hidden");
  }
  function glideMove(from, to, apply) {
    const movement = localStorage.getItem("chessite-piece-movement") || "medium";
    if (movement === "none") {
      const move = apply();
      if (move) {
        selected = null;
        playMoveSound(move);
        renderMoves();
      }
      return move;
    }
    const duration = movement === "slow" ? 450 : movement === "fast" ? 90 : 230;
    const source = $("board").querySelector(
      ".square:nth-child(" + (orderedSquares().indexOf(from) + 1) + ") .piece"
    );
    const ghost = source ? source.cloneNode(true) : null;
    const start = source ? source.getBoundingClientRect() : null;
    const move = apply();
    if (!move) return null;
    selected = null;
    playMoveSound(move);
    renderMoves();
    if (ghost && start) {
      const targetIndex = orderedSquares().indexOf(to),
        target = $("board").querySelector(".square:nth-child(" + (targetIndex + 1) + ") .piece"),
        end = target ? target.getBoundingClientRect() : null;
      if (end) {
        ghost.classList.add("piece-glide");
        ghost.style.left = start.left + "px";
        ghost.style.top = start.top + "px";
        ghost.style.width = start.width + "px";
        ghost.style.height = start.height + "px";
        ghost.style.transition = "none";
        document.body.appendChild(ghost);
        target.style.opacity = "0";
        void ghost.offsetWidth;
        ghost.style.transition = "transform " + duration + "ms cubic-bezier(.2,.75,.25,1)";
        ghost.style.transform =
          "translate(" +
          (end.left - start.left) +
          "px," +
          (end.top - start.top) +
          "px) scale(" +
          end.width / start.width +
          "," +
          end.height / start.height +
          ")";
        ghost.addEventListener(
          "transitionend",
          () => {
            ghost.remove();
            target.style.opacity = "";
          },
          { once: true }
        );
        setTimeout(() => {
          if (ghost.isConnected) ghost.remove();
          if (target.isConnected) target.style.opacity = "";
        }, duration + 80);
      }
    }
    return move;
  }
  function commitMove(from, to, prom) {
    if (manualResult) return;
    if (mode === "puzzle") {
      submitPuzzleMove(from, to, prom);
      return;
    }
    syncClock();
    const mover = game.turn(),
      m = glideMove(from, to, () => game.move({ from, to, promotion: prom || "q" }));
    if (!m) return;
    clockMoveCompleted(mover);
    selected = null;
    if (isGameOver(game)) {
      finishGame();
    } else if (mode !== "local" && !isHumanTurn()) scheduleBot();
  }
  function finishGame() {
    clearTimeout(botTimer);
    clearInterval(clockTimer);
    clockTimer = null;
    botBusy = false;
    renderMoves();
    const result = resultOf(game),
      winner = result === "1-0" ? "White" : result === "0-1" ? "Black" : "",
      loser = result === "1-0" ? "Black" : result === "0-1" ? "White" : "",
      draw = result === "½-½";
    let detail = manualResultReason
      ? manualResultReason === "resigned"
        ? loser + " resigned"
        : loser + " ran out of time"
      : game.in_checkmate()
        ? "Checkmate"
        : game.in_stalemate()
          ? "Stalemate"
          : game.in_threefold_repetition()
            ? "Threefold repetition"
            : game.insufficient_material()
              ? "Insufficient material"
              : game.in_draw()
                ? "Draw"
                : "Game finished";
    $("offlineResultKicker").textContent = draw ? "Game drawn" : "Game over";
    $("offlineResultTitle").textContent = draw ? "Draw" : winner + " wins";
    $("offlineResultDetail").textContent = detail;
    $("offlineResultOverlay").classList.remove("hidden");
    $("engineStatus").textContent = positionStatus(game) + " · Save this game to review it later.";
    if (manualResult && draw) playSound("draw");
    toast(positionStatus(game));
  }
  function readGameElo(pgn, headers, side) {
    const key = side === "w" ? "WhiteElo" : "BlackElo";
    let value = headers && headers[key];
    if (value === undefined || value === null || value === "") {
      const match = String(pgn || "").match(
        new RegExp("^\\s*\\[" + key + '\\s+"([^"]+)"\\]', "mi")
      );
      if (match) value = match[1];
    }
    const n = Number(String(value ?? "").replace(/[^0-9]/g, ""));
    return Number.isSafeInteger(n) && n >= 100 ? n : null;
  }
  function clampRating(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(1, Math.min(4000, Math.round(n))) : 1200;
  }
  function botLabel(type) {
    return BOT_MAP[type]?.name || { levy: "Levy", levyfish: "Levy" }[type] || "Stockfish";
  }
  function botInfo(type) {
    return (
      BOT_MAP[type] || {
        id: type,
        name: botLabel(type),
        elo: type === "levy" || type === "levyfish" ? 2400 : 1200,
        category: "Legacy",
      }
    );
  }
  function fillBotSelect(select) {
    select.innerHTML = "";
    BOT_ROSTER.forEach((group) => {
      const optgroup = document.createElement("optgroup");
      optgroup.label = group.category;
      group.bots.forEach(([id, name, elo]) => {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = name + " · " + (elo === 0 ? "????" : elo) + " Elo";
        optgroup.appendChild(option);
      });
      select.appendChild(optgroup);
    });
  }
  function makeBotFlag(type) {
    const code = BOT_FLAGS[type];
    if (!code) return null;
    const flag = document.createElement("img");
    flag.className = "bot-country-flag";
    flag.alt = code.toUpperCase() + " flag";
    flag.title = code.toUpperCase();
    flag.src = "https://flagcdn.com/" + code + ".svg";
    flag.onerror = () => {
      if (!flag.dataset.fallback) {
        flag.dataset.fallback = "1";
        flag.src = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/" + code + ".svg";
        return;
      }
      flag.remove();
    };
    return flag;
  }
  function updateBotPreview() {
    const w = botInfo($("whiteBotType").value),
      b = botInfo($("blackBotType").value),
      rating = (x) => (x.elo === 0 ? "????" : x.elo),
      preview = $("botPreview");
    preview.replaceChildren();
    const add = (label, bot) => {
      preview.append(document.createTextNode(label));
      const flag = makeBotFlag(bot.id);
      if (flag) preview.append(flag, document.createTextNode(" "));
      preview.append(document.createTextNode(bot.name + " (" + rating(bot) + ")"));
    };
    if (mode === "bots") {
      add("White: ", w);
      preview.append(document.createTextNode(" · "));
      add("Black: ", b);
    } else {
      const flag = makeBotFlag(w.id);
      if (flag) preview.append(flag, document.createTextNode(" "));
      preview.append(
        document.createTextNode(w.name + " · " + w.category + " · " + rating(w) + " Elo")
      );
    }
  }
  function openBotPicker(m) {
    mode = m;
    fillBotSelect($("whiteBotType"));
    fillBotSelect($("blackBotType"));
    $("whiteBotType").value = chosenBots.w;
    $("blackBotType").value = chosenBots.b;
    $("blackBotPick").classList.toggle("hidden", m !== "bots");
    $("botPickerTitle").textContent = m === "bots" ? "Choose both bots" : "Choose your opponent";
    $("botPreview").textContent = "";
    updateBotPreview();
    $("botPicker").classList.remove("hidden");
    $("modeSettings").classList.toggle("hidden", false);
  }
  async function loadLocalPlayerProfile() {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (!res.ok) return null;
      const data = await res.json();
      return data.user || null;
    } catch {
      return null;
    }
  }
  function makeUserFlag(countryCode) {
    const code = String(countryCode || "")
      .trim()
      .toLowerCase();
    if (!/^[a-z]{2}$/.test(code)) return null;
    const flag = document.createElement("img");
    flag.className = "bot-country-flag";
    flag.alt = code.toUpperCase() + " flag";
    flag.title = code.toUpperCase();
    flag.src = "https://flagcdn.com/" + code + ".svg";
    flag.onerror = () => {
      if (!flag.dataset.fallback) {
        flag.dataset.fallback = "1";
        flag.src = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/" + code + ".svg";
        return;
      }
      flag.remove();
    };
    return flag;
  }
  function setUserFlag(side, countryCode) {
    const name = $(side === "w" ? "whiteName" : "blackName");
    if (!name) return;
    const id = side + "BotFlag";
    $(id)?.remove();
    const flag = makeUserFlag(countryCode);
    if (flag) {
      flag.id = id;
      name.parentNode.insertBefore(flag, name);
    }
  }
  function setBotFlag(side, type, enabled = true) {
    const name = $(side === "w" ? "whiteName" : "blackName");
    if (!name) return;
    let flag = $(side + "BotFlag");
    if (!enabled || !BOT_FLAGS[type]) {
      if (flag) flag.remove();
      return;
    }
    if (!flag) {
      flag = makeBotFlag(type);
      if (!flag) return;
      flag.id = side + "BotFlag";
      name.parentNode.insertBefore(flag, name);
    } else {
      const fresh = makeBotFlag(type);
      if (!fresh) return;
      flag.replaceWith(fresh);
      flag = fresh;
      flag.id = side + "BotFlag";
    }
    flag.alt = botLabel(type) + " flag";
    flag.title = botLabel(type) + " fictional nationality";
  }
  function setPlayerAvatar(side, src, name, review = false) {
    const el = $(
      review
        ? side === "w"
          ? "reviewWhiteAvatar"
          : "reviewBlackAvatar"
        : side === "w"
          ? "whiteAvatar"
          : "blackAvatar"
    );
    if (!el) return;
    el.innerHTML = "";
    el.style.background = src ? "transparent" : "#000";
    el.style.color = "#fff";
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      el.appendChild(img);
    } else el.textContent = (String(name || "?").trim()[0] || "?").toUpperCase();
  }
  function botAvatar(type) {
    const id = String(type || "").toLowerCase();
    if (id.includes("fish")) return "/assets/avatars/StockfishLogo.png";
    if (id === "fischer" || id === "bobby") return "/assets/avatars/images%20(19).jpe";
    if (id === "magnus") return "/assets/avatars/images%20(20).jpe";
    if (id === "hikaru") return "/assets/avatars/images%20(21).jpe";
    if (id === "gukesh") return "/assets/avatars/images%20(22).jpe";
    return null;
  }
  function updatePuzzleStreak() {
    puzzleStreak = Math.max(0, Math.floor(Number(puzzleStreak) || 0));
    localStorage.setItem(puzzleStreakStorageKey, String(puzzleStreak));
    const streakEl = $("puzzleStreak");
    if (streakEl) streakEl.textContent = String(puzzleStreak);
  }
  function updatePuzzleRating() {
    puzzleRating = Math.max(
      100,
      Math.min(Number.MAX_SAFE_INTEGER, Math.round(Number(puzzleRating) || 1000))
    );
    localStorage.setItem(puzzleRatingStorageKey, String(puzzleRating));
    $("puzzleRating").textContent = String(puzzleRating);
    fetch("/api/puzzles/rating", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rating: puzzleRating }),
    }).catch(() => {});
  }
  async function syncPuzzleRating() {
    try {
      const response = await fetch("/api/puzzles/rating", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = await response.json();
      const saved = Number(data.rating) || 1000;
      const username = String(data.username || "")
        .trim()
        .toLowerCase();
      if (username) {
        puzzleRatingStorageKey = "chessite-puzzle-elo:" + username;
        puzzleStreakStorageKey = "chessite-puzzle-streak:" + username;
        puzzleBonusStreakStorageKey = "chessite-puzzle-bonus-streak:" + username;
        puzzleStreak = Number(localStorage.getItem(puzzleStreakStorageKey) || 0);
        puzzleBonusStreak = Number(localStorage.getItem(puzzleBonusStreakStorageKey) || 0);
        updatePuzzleStreak();
      }
      puzzleRating = saved;
      localStorage.setItem(puzzleRatingStorageKey, String(puzzleRating));
      localStorage.removeItem("chessite-puzzle-elo");
      $("puzzleRating").textContent = String(puzzleRating);
    } catch {}
  }
  function puzzleObjective(themes) {
    const tags = new Set(themes || []);
    const numberedMate = [...tags].find((tag) => /^mateIn[1-5]$/.test(tag));
    if (numberedMate) return "Find mate in " + numberedMate.slice(6);
    const objectives = [
      ["pillsburysMate", "Find Pillsbury's mate"],
      ["arabianMate", "Find the Arabian mate"],
      ["anastasiasMate", "Find Anastasia's mate"],
      ["bodenMate", "Find Boden's mate"],
      ["hookMate", "Find the hook mate"],
      ["smotheredMate", "Find a smothered mate"],
      ["backRankMate", "Find a back-rank mate"],
      ["dovetailMate", "Find the dovetail mate"],
      ["doubleBishopMate", "Find the double-bishop mate"],
      ["operaMate", "Find the opera mate"],
      ["zugzwang", "Find the winning move"],
      ["underPromotion", "Find an underpromotion"],
      ["promotion", "Find a promotion"],
      ["skewer", "Find a skewer"],
      ["fork", "Find a fork"],
      ["pin", "Find a pin"],
      ["discoveredAttack", "Find a discovered attack"],
      ["doubleCheck", "Find a double check"],
      ["deflection", "Find a deflection"],
      ["attraction", "Find an attraction"],
      ["clearance", "Find a clearance"],
      ["interference", "Find an interference"],
      ["xRayAttack", "Find an X-ray attack"],
      ["sacrifice", "Find the winning sacrifice"],
      ["trappedPiece", "Trap the piece"],
      ["hangingPiece", "Win a hanging piece"],
      ["capturingDefender", "Remove the defender"],
      ["defensiveMove", "Find the defensive move"],
      ["quietMove", "Find the quiet move"],
    ];
    const match = objectives.find(([tag]) => tags.has(tag));
    if (match) return match[1];
    if (tags.has("mate")) return "Find checkmate";
    return "Find the best move";
  }
  const PUZZLE_SESSION_KEY = "chessite-active-puzzle";
  function savePuzzleSession() {
    if (mode !== "puzzle" || !game || !puzzlePv.length || puzzleBusy) return;
    try {
      localStorage.setItem(
        PUZZLE_SESSION_KEY,
        JSON.stringify({
          fen: game.fen(),
          solution: puzzlePv,
          userMoves: puzzleUserMoves,
          moveIndex: puzzleUserMoveIndex,
          attemptsLeft: puzzleAttemptsLeft,
          hintUsed: puzzleHintUsed,
          hintArrows: puzzleHintArrows,
          themes: puzzleCurrentThemes,
          targetRating: Number($("puzzleProgress").dataset.rating || 1500),
          prompt: $("puzzlePrompt").textContent,
          status: $("puzzleStatus").textContent,
          progress: $("puzzleProgress").textContent,
        })
      );
    } catch (error) {}
  }
  function restorePuzzleSession() {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(PUZZLE_SESSION_KEY) || "null");
      if (
        !saved ||
        !saved.fen ||
        !Array.isArray(saved.solution) ||
        !Array.isArray(saved.userMoves) ||
        saved.moveIndex >= saved.userMoves.length ||
        saved.attemptsLeft <= 0
      )
        return false;
      game = new Chess(saved.fen);
      puzzlePv = saved.solution;
      puzzleUserMoves = saved.userMoves;
      puzzleUserMoveIndex = saved.moveIndex;
      puzzleAttemptsLeft = saved.attemptsLeft;
      puzzleHintUsed = !!saved.hintUsed;
      puzzleHintArrows = Array.isArray(saved.hintArrows) ? saved.hintArrows : [];
      puzzleCurrentThemes = Array.isArray(saved.themes) ? saved.themes : [];
      flipped = game.turn() === "b";
      mode = "puzzle";
      liveAnalysisEnabled = false;
      liveAnalysisToken++;
      liveAnalysisResult = null;
      liveAnalysisFen = "";
      gameArrows = [];
      puzzleBusy = false;
      manualResult = null;
      manualResultReason = null;
      selected = null;
      document.body.classList.add("puzzle-mode");
      $("offlineResultOverlay").classList.add("hidden");
      $("gameTitle").textContent = "Puzzles";
      $("puzzlePanel").classList.remove("hidden");
      $("puzzleRating").textContent = String(puzzleRating);
      $("puzzleProgress").dataset.rating = String(saved.targetRating || 1500);
      $("puzzlePrompt").textContent = saved.prompt || puzzleObjective(puzzleCurrentThemes);
      $("puzzleAttempts").textContent =
        puzzleAttemptsLeft + (puzzleAttemptsLeft === 1 ? " chance left" : " chances left");
      $("puzzleStatus").textContent = saved.status || "Your move.";
      $("puzzleProgress").textContent = saved.progress || "";
      $("puzzleHint").disabled = puzzleHintUsed;
      $("puzzleHint").textContent = puzzleHintUsed ? "Hint used" : "Use hint";
      $("nextPuzzle").disabled = true;
      $("liveAnalysisPanel").classList.add("hidden");
      show("play");
      renderMoves();
      return true;
    } catch (error) {
      localStorage.removeItem(PUZZLE_SESSION_KEY);
      return false;
    }
  }
  function resetLiveAnalysisForPuzzle() {
    liveAnalysisEnabled = false;
    liveAnalysisToken++;
    liveAnalysisFen = "";
    liveAnalysisResult = null;
    const board = $("board");
    if (board)
      board
        .querySelectorAll(".live-analysis-arrow, .arrow-overlay")
        .forEach((arrow) => arrow.remove());
    const panel = $("liveAnalysisContent");
    if (panel) panel.classList.add("hidden");
    const evalColumn = $("liveEvalColumn");
    if (evalColumn) evalColumn.classList.add("hidden");
    const livePanel = $("liveAnalysisPanel");
    if (livePanel) livePanel.classList.add("hidden");
    const toggle = $("liveAnalysisToggle");
    if (toggle) {
      toggle.textContent = "Turn on analysis";
      toggle.setAttribute("aria-pressed", "false");
    }
  }
  async function startPuzzleMode() {
    resetLiveAnalysisForPuzzle();
    if (restorePuzzleSession()) return;
    clearTimeout(botTimer);
    clearInterval(clockTimer);
    clockTimer = null;
    clockEnabled = false;
    mode = "puzzle";
    liveAnalysisEnabled = false;
    liveAnalysisToken++;
    liveAnalysisResult = null;
    liveAnalysisFen = "";
    gameArrows = [];
    puzzleBusy = true;
    puzzlePv = [];
    puzzleHintArrows = [];
    puzzleAttemptsLeft = 3;
    puzzleHintUsed = false;
    puzzleUserMoves = [];
    puzzleUserMoveIndex = 0;
    manualResult = null;
    manualResultReason = null;
    selected = null;
    flipped = false;
    document.body.classList.add("puzzle-mode");
    $("offlineResultOverlay").classList.add("hidden");
    $("gameTitle").textContent = "Puzzles";
    $("puzzlePanel").classList.remove("hidden");
    $("puzzleRating").textContent = String(puzzleRating);
    updatePuzzleStreak();
    $("puzzleStatus").textContent = "Finding a real-game puzzle…";
    $("puzzleProgress").textContent =
      "Selecting a vetted position from the Lichess puzzle database.";
    $("nextPuzzle").disabled = true;
    $("liveAnalysisPanel").classList.add("hidden");
    show("play");
    try {
      const base =
        "https://datasets-server.huggingface.co/rows?dataset=Lichess%2Fchess-puzzles&config=default&split=train&";
      if (!puzzleDatasetTotal) {
        const metadataResponse = await fetch(base + "offset=0&length=1");
        if (!metadataResponse.ok) throw new Error("Puzzle database is temporarily unavailable.");
        const metadata = await metadataResponse.json();
        puzzleDatasetTotal = Number(metadata.num_rows_total) || 0;
        if (!puzzleDatasetTotal) throw new Error("Could not read the puzzle database.");
      }
      let selectedPuzzle = null;
      const acceptedThemes = new Set([
        "mateIn1",
        "mateIn2",
        "fork",
        "skewer",
        "pin",
        "hangingPiece",
        "trappedPiece",
        "discoveredAttack",
        "doubleCheck",
        "backRankMate",
        "smotheredMate",
        "deflection",
        "attraction",
        "sacrifice",
        "promotion",
        "underPromotion",
      ]);
      for (let attempt = 0; attempt < 60 && !selectedPuzzle; attempt++) {
        const offset = Math.floor(Math.random() * Math.max(1, puzzleDatasetTotal - 100));
        const response = await fetch(base + "offset=" + offset + "&length=100", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Puzzle database returned HTTP " + response.status + ".");
        const data = await response.json();
        const candidates = (data.rows || [])
          .map((entry) => entry.row)
          .filter(
            (row) =>
              row && row.FEN && row.Moves && Number(row.Rating) >= 200 && Number(row.Rating) <= 3000
          );
        for (const row of candidates.sort(() => Math.random() - 0.5)) {
          const themes = Array.isArray(row.Themes)
            ? row.Themes.map((theme) => String(theme).trim()).filter(Boolean)
            : String(row.Themes || "")
                .split(/[\s,]+/)
                .filter(Boolean);
          if (!themes.length) continue;
          const position = new Chess(row.FEN);
          const moves = String(row.Moves).trim().split(/\s+/);
          if (moves.length < 2 || moves.length > 8) continue;
          if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moves[0])) continue;
          const opponentMove = position.move({
            from: moves[0].slice(0, 2),
            to: moves[0].slice(2, 4),
            promotion: moves[0][4] || "q",
          });
          if (!opponentMove || position.game_over()) continue;
          const solution = moves.slice(1);
          if (Math.ceil(solution.length / 2) > 4) continue;
          const verifier = new Chess(position.fen());
          let valid = true;
          for (const uci of solution) {
            if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
              valid = false;
              break;
            }
            const played = verifier.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci[4] || "q",
            });
            if (!played) {
              valid = false;
              break;
            }
          }
          if (!valid || ![1, 3, 5, 7].includes(solution.length)) continue;
          selectedPuzzle = {
            position: position.fen(),
            solution,
            rating: Number(row.Rating) || 1500,
            themes,
            id: String(row.PuzzleId || ""),
          };
          break;
        }
      }
      if (!selectedPuzzle) throw new Error("Couldn't find a suitable puzzle. Try again.");
      game = new Chess(selectedPuzzle.position);
      puzzlePv = selectedPuzzle.solution;
      puzzleUserMoves = puzzlePv.filter((move, index) => index % 2 === 0);
      if (!puzzleUserMoves.length) throw new Error("The selected puzzle has no solution.");
      puzzleUserMoveIndex = 0;
      flipped = game.turn() === "b";
      $("puzzleProgress").dataset.rating = String(selectedPuzzle.rating);
      $("puzzlePrompt").textContent = puzzleObjective(selectedPuzzle.themes);
      $("puzzleAttempts").textContent = "3 chances left";
      puzzleHintArrows = [];
      puzzleCurrentThemes = selectedPuzzle.themes;
      $("puzzleStatus").textContent = "Your move.";
      $("puzzleProgress").textContent = "";
      puzzleBusy = false;
      $("nextPuzzle").disabled = true;
      renderMoves();
      savePuzzleSession();
    } catch (error) {
      puzzleBusy = false;
      $("nextPuzzle").disabled = false;
      $("puzzleStatus").textContent = error.message || "Could not load a puzzle.";
      $("puzzleProgress").textContent = "Check your connection, then try again.";
      renderMoves();
    }
  }
  function usePuzzleHint() {
    if (mode !== "puzzle" || puzzleBusy || puzzleHintUsed || !puzzleUserMoves.length) return;
    puzzleHintUsed = true;
    $("puzzleHint").disabled = true;
    $("puzzleHint").textContent = "Hint used";
    const firstMove = puzzleUserMoves[puzzleUserMoveIndex];
    if (puzzleUserMoves.length === 1) {
      puzzleHintArrows = [{ from: firstMove.slice(0, 2), to: firstMove.slice(2, 4) }];
      $("puzzleProgress").textContent = "Follow the arrow to find the move.";
      renderBoard();
      savePuzzleSession();
      return;
    }
    const tags = new Set(puzzleCurrentThemes || []);
    const hints = [
      ["fork", "Look for a move that attacks two pieces at once."],
      ["skewer", "Attack a valuable piece so it must move, exposing another piece behind it."],
      ["pin", "Look for a piece that cannot move without exposing something more valuable."],
      ["hangingPiece", "Look for an undefended piece you can win."],
      ["trappedPiece", "Find a way to restrict the opponent's piece until it can be captured."],
      ["discoveredAttack", "Move one piece to uncover an attack from another."],
      ["doubleCheck", "Look for a move that gives check with two pieces at once."],
      ["backRankMate", "Look for a mating attack along the opponent's back rank."],
      ["deflection", "Try to distract a defender from the piece or square it protects."],
      ["attraction", "Try to lure an enemy piece onto a vulnerable square."],
      ["sacrifice", "Consider giving up material to gain a stronger tactical result."],
      ["mateIn2", "Look for a forcing first move. The follow-up should leave no escape from mate."],
      ["mateIn1", "Look for a direct checkmate."],
      ["promotion", "Look for a pawn that can advance to its final rank."],
    ];
    const hint = hints.find(([tag]) => tags.has(tag));
    $("puzzleProgress").textContent = hint
      ? hint[1]
      : "Look for forcing moves: checks, captures, and threats.";
    savePuzzleSession();
  }
  async function submitPuzzleMove(from, to, promotionPiece) {
    if (puzzleBusy || puzzleUserMoveIndex >= puzzleUserMoves.length) return;
    const attempted = from + to + (promotionPiece || "");
    const expected = puzzleUserMoves[puzzleUserMoveIndex];
    let accepted = attempted === expected;
    if (!accepted) {
      const alternative = new Chess(game.fen());
      const alternativeMove = alternative.move({ from, to, promotion: promotionPiece || "q" });
      accepted = !!alternativeMove && alternative.in_checkmate();
    }
    // A Lichess "hangingPiece" theme can have several equally valid
    // captures. Accept any legal capture of an enemy piece that is attacked
    // by the side to move and has no defenders, not just the dataset's PV.
    if (!accepted && (puzzleCurrentThemes || []).includes("hangingPiece")) {
      const target = game.get(to);
      const movingSide = game.turn();
      const enemySide = movingSide === "w" ? "b" : "w";
      const isCapture = !!target && target.color === enemySide && target.type !== "k";
      if (isCapture) {
        const attackers = game.attackers(to, movingSide);
        const defenders = game.attackers(to, enemySide);
        accepted = attackers.length > 0 && defenders.length === 0;
      }
    }
    if (!accepted) {
      puzzleAttemptsLeft--;
      $("puzzleAttempts").textContent =
        puzzleAttemptsLeft + (puzzleAttemptsLeft === 1 ? " chance left" : " chances left");
      if (puzzleAttemptsLeft <= 0) {
        await syncPuzzleRating();
        // The visible streak is frozen on a failed puzzle, but bonus eligibility
        // must restart so a preserved streak cannot be reused to farm Elo.
        puzzleBonusStreak = 0;
        localStorage.setItem(puzzleBonusStreakStorageKey, "0");
        puzzleRating = Math.max(100, puzzleRating - 4);
        updatePuzzleStreak();
        updatePuzzleRating();
        $("puzzleStatus").textContent = "No chances left. The puzzle is over.";
        $("puzzleProgress").textContent =
          "The correct move was " + expected.slice(0, 2) + " to " + expected.slice(2, 4) + ".";
        puzzleBusy = true;
        $("puzzleHint").disabled = true;
        $("nextPuzzle").disabled = false;
      } else {
        $("puzzleStatus").textContent = "Not quite. Try again.";
        $("puzzleProgress").textContent = "You have " + puzzleAttemptsLeft + " chances remaining.";
      }
      if (puzzleAttemptsLeft > 0) savePuzzleSession();
      else localStorage.removeItem(PUZZLE_SESSION_KEY);
      playSound("move");
      return;
    }
    const move = game.move({ from, to, promotion: promotionPiece || "q" });
    if (!move) return;
    selected = null;
    playMoveSound(move);
    puzzleUserMoveIndex++;
    if (puzzleUserMoveIndex >= puzzleUserMoves.length) {
      // Admin rating changes must win over a stale value held by an open puzzle tab.
      await syncPuzzleRating();
      const targetRating = Number($("puzzleProgress").dataset.rating || 1500);
      const expectedScore = 1 / (1 + Math.pow(10, (targetRating - puzzleRating) / 400));
      const baseRatingGain = Math.max(2, Math.round(24 * (1 - expectedScore)));
      puzzleStreak++;
      puzzleBonusStreak++;
      localStorage.setItem(puzzleBonusStreakStorageKey, String(puzzleBonusStreak));
      // Bonus progression follows uninterrupted solves, not the frozen display streak.
      const streakBonus =
        puzzleBonusStreak <= 15
          ? Math.round((puzzleBonusStreak - 1) * (100 / 14))
          : 100 + Math.floor(20 * Math.sqrt(puzzleBonusStreak - 15));
      const ratingGain = baseRatingGain + streakBonus;
      updatePuzzleStreak();
      puzzleRating += ratingGain;
      updatePuzzleRating();
      $("nextPuzzle").disabled = false;
      $("puzzleHint").disabled = true;
      localStorage.removeItem(PUZZLE_SESSION_KEY);
      $("puzzleStatus").textContent =
        "Solved! +" +
        ratingGain +
        " Puzzle Elo" +
        (streakBonus ? " (+" + streakBonus + " streak bonus)" : "");
      $("puzzleProgress").textContent =
        "You found the full " +
        puzzleUserMoves.length +
        "-move solution. Streak: " +
        puzzleStreak +
        ".";
      renderMoves();
      return;
    }
    const replyUci = puzzlePv[(puzzleUserMoveIndex - 1) * 2 + 1];
    if (replyUci) {
      const reply = game.move({
        from: replyUci.slice(0, 2),
        to: replyUci.slice(2, 4),
        promotion: replyUci[4] || "q",
      });
      if (reply) playMoveSound(reply);
    }
    $("puzzleStatus").textContent = "Correct. Find the next move.";
    $("puzzleProgress").textContent =
      "Move " + (puzzleUserMoveIndex + 1) + " of " + puzzleUserMoves.length;
    renderMoves();
    savePuzzleSession();
  }
  function startGame(m) {
    document.body.classList.remove("puzzle-mode");
    $("puzzlePanel").classList.add("hidden");
    liveAnalysisEnabled = false;
    liveAnalysisToken++;
    liveAnalysisFen = "";
    liveAnalysisResult = null;
    clearInterval(clockTimer);
    clockTimer = null;
    showBotDialogue("w", "");
    showBotDialogue("b", "");
    mode = m;
    const picked = $("whiteBotType").value || "maya";
    botTypes =
      m === "bots" ? { w: picked, b: $("blackBotType").value || "eric" } : { w: picked, b: picked };
    chosenBots = { w: picked, b: m === "bots" ? botTypes.b : picked };
    currentRatings = { w: botInfo(botTypes.w).elo, b: botInfo(botTypes.b).elo };
    const rawFen = $("startFenInput").value.trim();
    try {
      const test = new Chess();
      if (rawFen && !test.load(rawFen)) throw new Error("Invalid FEN string.");
      startFen = rawFen ? rawFen.replace(/\s+/g, " ").trim() : new Chess().fen();
      game = new Chess(startFen);
    } catch (e) {
      toast("Invalid FEN: " + e.message);
      $("startFenInput").focus();
      return;
    }
    gameArrows = [];
    gameCircles = [];
    drawOffersThisGame = new Set();
    manualResult = null;
    manualResultReason = null;
    $("offlineResultOverlay").classList.add("hidden");
    selected = null;
    pendingPremoves = [];
    flipped = false;
    botBusy = false;
    clearTimeout(botTimer);
    botStrength = Number($("skill")?.value ?? 6);
    botDelay = Number($("botSpeed").value);
    const chosen = $("side").value,
      humanSide = chosen === "random" ? (Math.random() < 0.5 ? "w" : "b") : chosen;
    botSide = m === "bot" ? (humanSide === "w" ? "b" : "w") : "both";
    flipped = m === "bot" && humanSide === "b";
    $("sidePick").classList.toggle("hidden", m === "bots");
    if (m === "bot") botTypes[botSide === "w" ? "b" : "w"] = botTypes[botSide === "w" ? "b" : "w"];
    $("gameTitle").textContent =
      m === "local" ? "Player vs Player" : m === "bot" ? "Player vs Bot" : "Bot vs Bot";
    $("whiteName").textContent =
      m === "bot"
        ? botSide === "w"
          ? botLabel(botTypes.w)
          : "You"
        : m === "bots"
          ? botLabel(botTypes.w)
          : "White";
    $("blackName").textContent =
      m === "bot"
        ? botSide === "b"
          ? botLabel(botTypes.b)
          : "You"
        : m === "bots"
          ? botLabel(botTypes.b)
          : "Black";
    setBotFlag("w", botTypes.w, m === "bots" || (m === "bot" && botSide === "w"));
    setBotFlag("b", botTypes.b, m === "bots" || (m === "bot" && botSide === "b"));
    if (m === "bot")
      setUserFlag(
        botSide === "w" ? "b" : "w",
        localStorage.getItem("chessite-country-code") || "us"
      );
    setPlayerAvatar(
      "w",
      m === "bots" || (m === "bot" && botSide === "w") ? botAvatar(botTypes.w) : null,
      $("whiteName").textContent
    );
    setPlayerAvatar(
      "b",
      m === "bots" || (m === "bot" && botSide === "b") ? botAvatar(botTypes.b) : null,
      $("blackName").textContent
    );
    $("whiteElo").classList.toggle("hidden", m !== "bot");
    $("blackElo").classList.toggle("hidden", m !== "bot");
    $("whiteElo").textContent =
      m === "bot" ? "· " + (botSide === "w" ? botInfo(botTypes.w).elo : "Unrated") + " Elo" : "";
    $("blackElo").textContent =
      m === "bot" ? "· " + (botSide === "b" ? botInfo(botTypes.b).elo : "Unrated") + " Elo" : "";
    const whiteBubble = $("whiteDialogue"),
      blackBubble = $("blackDialogue");
    if (whiteBubble)
      whiteBubble.style.display =
        m === "bots" || (m === "bot" && botSide === "w") ? "inline-block" : "none";
    if (blackBubble)
      blackBubble.style.display =
        m === "bots" || (m === "bot" && botSide === "b") ? "inline-block" : "none";
    if (m === "bots") {
      showBotDialogue("w", BOT_DIALOGUE[botTypes.w]?.start?.[0] || "");
      showBotDialogue("b", BOT_DIALOGUE[botTypes.b]?.start?.[0] || "");
    } else if (m === "bot") {
      showBotDialogue(
        botSide,
        BOT_DIALOGUE[botSide] && BOT_DIALOGUE[botSide].start
          ? BOT_DIALOGUE[botSide].start[0] || ""
          : ""
      );
    }
    $("gameDetails").textContent =
      m === "local"
        ? "Two players share this device."
        : m === "bot"
          ? "You are playing " +
            (botSide === "w" ? "Black" : "White") +
            ". Opponent: " +
            botLabel(botTypes[botSide]) +
            ". Stockfish strength: " +
            botStrength +
            "/20."
          : "White: " +
            botLabel(botTypes.w) +
            " · Black: " +
            botLabel(botTypes.b) +
            ". Stockfish-based joke personalities use specialized move selection.";
    show("play");
    startLocalClock();
    renderMoves();
    if (m === "bot") {
      loadLocalPlayerProfile().then((profile) => {
        const human = botSide === "w" ? "b" : "w",
          name = $(human === "w" ? "whiteName" : "blackName").textContent;
        currentRatings[human] = profile
          ? Number(profile.blitz_rating ?? profile.rating) || null
          : null;
        setPlayerAvatar(human, profile?.avatar_data || null, name);
        setUserFlag(human, localStorage.getItem("chessite-country-code") || "us");
        const el = $(human === "w" ? "whiteElo" : "blackElo");
        if (el)
          el.textContent =
            "· " + (currentRatings[human] ?? "Unrated") + (currentRatings[human] ? " Elo" : "");
      });
    }
    if (m !== "local" && !isHumanTurn()) scheduleBot();
  }
  function scheduleBot() {
    clearTimeout(botTimer);
    if (isGameOver(game) || mode === "local") return;
    let delay = botDelay;
    if (clockEnabled) {
      const left = Math.max(0, clockRemaining[game.turn()] + clockIncrement);
      const spend = Math.min(8000, Math.max(400, left * 0.025));
      const reserve = left < 5000 ? Math.max(150, left - 900) : spend;
      delay = Math.min(spend, reserve) * (0.7 + Math.random() * 0.6);
    }
    botTimer = setTimeout(() => engineMove(), Math.max(35, Math.round(delay)));
  }
  function engineWorkerPaths() {
    // Only the single-threaded build is packaged in this repository.
    // Never request the missing threaded bundle on isolated pages.
    return ["/engine/stockfish-19-lite-single.js"];
  }
  function ensureEngine() {
    if (engineReady && engine) return Promise.resolve();
    if (engineInitPromise) return engineInitPromise;
    engineInitPromise = new Promise((resolve, reject) => {
      let settled = false,
        timeout = null,
        index = 0;
      const paths = engineWorkerPaths();
      const fail = (error) => {
        if (settled) return;
        clearTimeout(timeout);
        engineWait = null;
        if (engine) {
          engine.terminate();
          engine = null;
        }
        engineReady = false;
        if (index < paths.length) {
          startNext();
          return;
        }
        settled = true;
        reject(error);
      };
      const ready = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        engineWait = null;
        resolve();
      };
      const startNext = () => {
        clearTimeout(timeout);
        if (engine) {
          engine.terminate();
          engine = null;
        }
        const path = paths[index++];
        try {
          engine = new Worker(path);
          engine.onmessage = (e) => handleEngineMessage(String(e.data || ""));
          engine.onerror = (e) =>
            fail(
              new Error(
                "Stockfish worker failed at " + path + ": " + (e.message || "worker load error")
              )
            );
          engine.onmessageerror = () => fail(new Error("Stockfish sent an unreadable message."));
          engineWait = ready;
          timeout = setTimeout(
            () => fail(new Error("Stockfish took too long to initialize at " + path)),
            30000
          );
          engine.postMessage("uci");
        } catch (e) {
          fail(e);
        }
      };
      startNext();
    }).catch((error) => {
      engineInitPromise = null;
      throw error;
    });
    return engineInitPromise;
  }
  function handleEngineMessage(line) {
    if (line === "uciok") {
      const threads = 1;
      engine.postMessage("setoption name Threads value " + threads);
      engine.postMessage("setoption name Hash value 128");
      engine.postMessage("setoption name MultiPV value 1");
      engine.postMessage("isready");
      return;
    }
    if (line === "readyok") {
      engineReady = true;
      if (engineWait) {
        engineWait();
        engineWait = null;
      }
      return;
    }
    if (engineWait && line.startsWith("info ")) {
      if (!/\bmultipv\s+\d+/.test(line) || /\bmultipv\s+1\b/.test(line)) engineWait.info = line;
      if (engineWait.infos) engineWait.infos.push(line);
      return;
    }
    if (engineWait && line.startsWith("bestmove ")) {
      const w = engineWait;
      engineWait = null;
      w.resolve(line.split(/\s+/)[1]);
      return;
    }
    if (engineWait && line.startsWith("info ")) engineWait.info = line;
  }
  function engineCommand(cmd) {
    return ensureEngine().then(
      () =>
        new Promise((resolve, reject) => {
          const start = () => {
            engineWait = { resolve, reject, info: "" };
            engine.postMessage(cmd);
          };
          if (engineReady) start();
          else {
            const old = engineWait;
            engineWait = () => start();
            setTimeout(() => {
              if (engineWait && typeof engineWait === "function") {
                engineWait = null;
                reject(new Error("Engine did not become ready"));
              }
            }, 30000);
          }
        })
    );
  }
  function engineSearch(fen, depth, skill, multi) {
    const task = engineSearchQueue
      .then(() => ensureEngine())
      .then(
        () =>
          new Promise((resolve, reject) => {
            const begin = () => {
              const wait = { info: "", infos: [], reject };
              wait.resolve = (best) => resolve({ best, info: wait.info, infos: wait.infos });
              engineWait = wait;
              engine.postMessage(
                "setoption name Skill Level value " + (skill === undefined ? 20 : skill)
              );
              if (multi) engine.postMessage("setoption name MultiPV value " + multi);
              engine.postMessage("position fen " + fen);
              engine.postMessage(depth === "max" ? "go movetime 10000" : "go depth " + depth);
            };
            if (engineReady) begin();
            else {
              const poll = () => (engineReady ? begin() : setTimeout(poll, 80));
              poll();
            }
          })
      );
    engineSearchQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }
  let postGameEngine = null,
    postGameEngineReady = false,
    postGameEngineInitPromise = null,
    postGameEngineWait = null,
    postGameSearchQueue = Promise.resolve();
  function ensurePostGameEngine() {
    if (postGameEngineReady && postGameEngine) return Promise.resolve();
    if (postGameEngineInitPromise) return postGameEngineInitPromise;
    postGameEngineInitPromise = new Promise((resolve, reject) => {
      let settled = false,
        timeout = null,
        index = 0;
      const paths = engineWorkerPaths();
      const fail = (error) => {
        if (settled) return;
        clearTimeout(timeout);
        postGameEngineWait = null;
        if (postGameEngine) {
          postGameEngine.terminate();
          postGameEngine = null;
        }
        postGameEngineReady = false;
        if (index < paths.length) {
          startNext();
          return;
        }
        settled = true;
        reject(error);
      };
      const ready = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        postGameEngineWait = null;
        resolve();
      };
      const startNext = () => {
        clearTimeout(timeout);
        if (postGameEngine) {
          postGameEngine.terminate();
          postGameEngine = null;
        }
        const path = paths[index++];
        try {
          postGameEngine = new Worker(path);
          postGameEngine.onmessage = (e) => {
            const line = String(e.data || "");
            if (line === "uciok") {
              const threads = window.crossOriginIsolated
                ? Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1))
                : 1;
              postGameEngine.postMessage("setoption name Threads value " + threads);
              postGameEngine.postMessage("setoption name Hash value 128");
              postGameEngine.postMessage("setoption name MultiPV value 1");
              postGameEngine.postMessage("isready");
              return;
            }
            if (line === "readyok") {
              postGameEngineReady = true;
              if (postGameEngineWait) {
                postGameEngineWait();
                postGameEngineWait = null;
              }
              return;
            }
            if (postGameEngineWait && line.startsWith("info ")) {
              if (!/\bmultipv\s+\d+/.test(line) || /\bmultipv\s+1\b/.test(line))
                postGameEngineWait.info = line;
              if (postGameEngineWait.infos) postGameEngineWait.infos.push(line);
              return;
            }
            if (postGameEngineWait && line.startsWith("bestmove ")) {
              const w = postGameEngineWait;
              postGameEngineWait = null;
              w.resolve(line.split(/\s+/)[1]);
            }
          };
          postGameEngine.onerror = (e) =>
            fail(
              new Error(
                "Post-game worker failed at " + path + ": " + (e.message || "worker load error")
              )
            );
          postGameEngine.onmessageerror = () =>
            fail(new Error("Post-game worker sent unreadable data"));
          postGameEngineWait = ready;
          timeout = setTimeout(
            () => fail(new Error("Post-game engine took too long to initialize")),
            30000
          );
          postGameEngine.postMessage("uci");
        } catch (e) {
          fail(e);
        }
      };
      startNext();
    }).catch((error) => {
      postGameEngineInitPromise = null;
      throw error;
    });
    return postGameEngineInitPromise;
  }
  function localPostGameSearch(fen, depth, multi = 8) {
    const task = postGameSearchQueue
      .then(() => ensurePostGameEngine())
      .then(
        () =>
          new Promise((resolve, reject) => {
            let settled = false,
              timeout = null,
              pollTimer = null;
            const finish = (error, result) => {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              clearTimeout(pollTimer);
              if (postGameEngineWait === wait) postGameEngineWait = null;
              if (error) reject(error);
              else resolve(result);
            };
            const wait = {
              info: "",
              infos: [],
              resolve: (best) =>
                finish(null, {
                  best,
                  info: wait.info,
                  infos: wait.infos,
                  source: "Local Stockfish",
                  scorePerspective: "side-to-move",
                }),
            };
            const begin = () => {
              if (settled) return;
              if (!postGameEngine || !postGameEngineReady) {
                finish(new Error("Local Stockfish worker became unavailable."));
                return;
              }
              postGameEngineWait = wait;
              try {
                postGameEngine.postMessage("setoption name Skill Level value 20");
                postGameEngine.postMessage("setoption name MultiPV value " + multi);
                postGameEngine.postMessage("position fen " + fen);
                postGameEngine.postMessage("go depth " + depth);
              } catch (error) {
                finish(
                  new Error(
                    "Could not start local Stockfish search: " +
                      ((error && error.message) || error) +
                      " FEN: " +
                      fen
                  )
                );
              }
            };
            if (postGameEngineReady) begin();
            else {
              const poll = () => {
                if (settled) return;
                if (postGameEngineReady) begin();
                else pollTimer = setTimeout(poll, 80);
              };
              poll();
            }
          })
      );
    postGameSearchQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }
  let cloudAnalysisAbort = null,
    cloudAnalysisControllers = new Set(),
    cloudAnalysisStopped = false,
    analysisEngineMode = "lichess",
    lichessCooldownUntil = 0;
  async function requestLichessCloudEval(fen, multi = 1, signal) {
    if (Date.now() < lichessCooldownUntil)
      throw new Error("Lichess rate-limit cooldown is active.");
    const url = new URL("https://chessite-api.mistarkitty.workers.dev/api/cloud-eval");
    url.searchParams.set("fen", fen);
    url.searchParams.set("multiPv", String(Math.max(1, Math.min(5, multi))));
    url.searchParams.set("variant", "standard");
    const response = await fetch(url.toString(), { method: "GET", signal });
    if (response.status === 429) {
      lichessCooldownUntil = Date.now() + 60000;
      throw new Error("Lichess rate limit reached. Cloud requests paused for 60 seconds.");
    }
    if (!response.ok) throw new Error("Lichess Cloud Eval returned HTTP " + response.status);
    return await response.json();
  }
  function cloudEvalToSearch(data, fen, depth) {
    if (
      !data ||
      !Array.isArray(data.pvs) ||
      !data.pvs.length ||
      !Number.isFinite(data.depth) ||
      data.depth < 16
    )
      throw new Error("Position is not available in Lichess's cloud database.");
    const requested = fen.trim().split(/\s+/),
      returned = typeof data.fen === "string" ? data.fen.trim().split(/\s+/) : null;
    if (returned && requested.slice(0, 4).join(" ") !== returned.slice(0, 4).join(" "))
      throw new Error("Lichess returned an evaluation for a different position.");
    const infos = [];
    data.pvs.slice(0, 5).forEach((pv, index) => {
      if (typeof pv.moves !== "string" || !pv.moves.trim()) return;
      let score;
      if (Number.isFinite(pv.cp)) score = "cp " + Math.round(pv.cp);
      else if (Number.isFinite(pv.mate)) score = "mate " + Math.round(pv.mate);
      else return;
      infos.push(
        "info depth " +
          depth +
          " multipv " +
          (index + 1) +
          " score " +
          score +
          " pv " +
          pv.moves.trim().split(/\s+/).join(" ")
      );
    });
    if (!infos.length) throw new Error("Lichess returned no usable principal variation.");
    const first = infos[0],
      best = first.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/)?.[1];
    if (!best) throw new Error("Lichess returned an invalid principal variation.");
    const board = new Chess(fen);
    if (!board.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] || "q" }))
      throw new Error("Lichess returned an illegal best move for this position.");
    return {
      best,
      info: first,
      infos,
      source: "Lichess Cloud",
      scorePerspective: "white",
      cloudDepth: data.depth,
      cloudKnodes: data.knodes || 0,
    };
  }
  function scoreFromResult(result, turn) {
    if (!result) return null;
    const m = (result.info || "").match(/score (cp|mate) (-?\d+)/);
    if (!m) return null;
    let value = m[1] === "cp" ? Number(m[2]) / 100 : Number(m[2]) > 0 ? 10 : -10;
    if (result.scorePerspective !== "white" && turn === "b") value = -value;
    return value;
  }
  function mateFromResult(result, turn) {
    if (!result) return null;
    const m = (result.info || "").match(/score mate (-?\d+)/);
    if (!m) return null;
    let value = Number(m[1]);
    if (result.scorePerspective !== "white" && turn === "b") value = -value;
    return value;
  }
  async function postGameSearch(fen, depth, multi = 8) {
    const controller = new AbortController();
    cloudAnalysisAbort = controller;
    cloudAnalysisControllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      if (multi <= 5) {
        try {
          const cached = await requestLichessCloudEval(fen, 5, controller.signal);
          const result = cloudEvalToSearch(cached, fen, depth);
          analysisEngineMode = "lichess";
          $("engineLine").textContent = "Lichess Cloud · cached depth " + result.cloudDepth;
          return result;
        } catch (error) {
          if (cloudAnalysisStopped) throw error;
          if (lichessCooldownUntil > Date.now())
            $("analysisStatus").textContent =
              "Lichess rate limited the cloud lookup. Switching to local Stockfish…";
        }
      }
      if (cloudAnalysisStopped) throw new Error("Analysis stopped.");
      analysisEngineMode = "local";
      $("analysisStatus").textContent =
        "Position not cached by Lichess. Switching to local Stockfish…";
      return await localPostGameSearch(fen, depth, multi);
    } finally {
      clearTimeout(timeout);
      cloudAnalysisControllers.delete(controller);
      if (cloudAnalysisAbort === controller)
        cloudAnalysisAbort = cloudAnalysisControllers.values().next().value || null;
    }
  }
  function equivalentBestMoves(infos, depth, toleranceCp = 8) {
    const latest = new Map();
    for (const line of infos || []) {
      if (!line.startsWith("info ")) continue;
      const d = line.match(/\bdepth (\d+)/),
        mp = line.match(/\bmultipv (\d+)/),
        score = line.match(/\bscore (cp|mate) (-?\d+)/),
        pv = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);
      if (!d || !mp || !score || !pv || Number(d[1]) !== depth) continue;
      let cp = Number(score[2]);
      if (score[1] === "mate")
        cp = (cp > 0 ? 100000 : -100000) - Math.sign(cp) * Math.min(999, Math.abs(cp));
      const rank = Number(mp[1]),
        prior = latest.get(rank);
      if (!prior || Number(d[1]) >= prior.depth)
        latest.set(rank, { depth: Number(d[1]), cp, uci: pv[1] });
    }
    const candidates = [...latest.values()];
    if (!candidates.length) return new Set();
    const top = Math.max(...candidates.map((x) => x.cp));
    return new Set(candidates.filter((x) => top - x.cp <= toleranceCp).map((x) => x.uci));
  }
  function mateFromInfo(line, turn) {
    const m = line.match(/score mate (-?\d+)/);
    if (!m) return null;
    return Number(m[1]);
  }
  function scoreFromInfo(line, turn) {
    const m = line.match(/score (cp|mate) (-?\d+)/);
    if (!m) return null;
    return m[1] === "cp" ? Number(m[2]) / 100 : Number(m[2]) > 0 ? 10 : -10;
  }
  async function chooseJokeMove(personality) {
    const legal = game.moves({ verbose: true });
    if (!legal.length) return null;
    const root = game.turn(),
      sign = root === "w" ? 1 : -1;
    const isBrilliant = personality === "brilliantfish",
      isWitty = personality === "witty",
      isLevy = personality === "levy";
    const depth = personality === "blunderfish" ? 4 : isBrilliant || isWitty || isLevy ? 16 : 6;
    const multi =
      isBrilliant || isWitty ? 8 : isLevy ? Math.min(12, legal.length) : Math.max(1, legal.length);
    const result = await engineSearch(game.fen(), depth, 20, multi);
    const latest = new Map();
    (result.infos || []).forEach((line) => {
      const d = line.match(/\bdepth (\d+)\b/),
        n = line.match(/\bmultipv (\d+)\b/),
        pv = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);
      if (!d || !pv) return;
      const index = n ? Number(n[1]) : 1,
        level = Number(d[1]),
        old = latest.get(index);
      if (!old || level >= old.depth) {
        const sm = line.match(/\bscore (cp|mate) (-?\d+)/);
        if (!sm) return;
        let white =
          sm[1] === "cp"
            ? Number(sm[2]) / 100
            : Number(sm[2]) > 0
              ? 100000 - Math.abs(Number(sm[2]))
              : -100000 + Math.abs(Number(sm[2]));
        if (root === "b") white = -white;
        latest.set(index, { depth: level, uci: pv[1], score: white * sign });
      }
    });
    const candidates = [];
    for (const entry of latest.values()) {
      const move = legal.find((m) => m.from + m.to + (m.promotion || "") === entry.uci);
      if (!move) continue;
      const after = new Chess(game.fen());
      after.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
      const piece = game.get(move.from);
      candidates.push({
        ...entry,
        move,
        sacrifice: isPieceSacrifice(game, after, move, null, null),
        sacrificeValue: (() => {
          if (!piece) return 0;
          const base = materialBalance(game, piece.color);
          let loss = 0;
          after
            .moves({ verbose: true })
            .filter((x) => x.to === move.to && x.captured)
            .forEach((x) => {
              const test = new Chess(after.fen());
              test.move({ from: x.from, to: x.to, promotion: x.promotion || "q" });
              loss = Math.max(loss, base - materialBalance(test, piece.color));
            });
          return loss;
        })(),
      });
    }
    if (!candidates.length) {
      const fallback = await engineSearch(
        game.fen(),
        isBrilliant || isWitty || isLevy ? 16 : 5,
        20,
        1
      );
      const u = fallback.best;
      return u && u !== "(none)"
        ? legal.find((m) => m.from + m.to + (m.promotion || "") === u) || null
        : null;
    }
    if (personality === "blunderfish") return candidates.sort((a, b) => a.score - b.score)[0].move;
    const bestScore = Math.max(...candidates.map((x) => x.score));
    const preAlreadyWinning = bestScore >= 2.5;
    const tolerance = isBrilliant ? 1.5 : isWitty ? 2.25 : isLevy ? 4 : 0.25;
    const qualifying = candidates.filter(
      (x) =>
        x.sacrifice &&
        x.sacrificeValue >= 0.5 &&
        x.score >= bestScore - tolerance &&
        x.score >= (isLevy ? -8 : isWitty ? -2 : -1) &&
        !preAlreadyWinning &&
        (!isLevy || game.get(x.move.from)?.type === "r")
    );
    if (isLevy && qualifying.length)
      return qualifying.sort((a, b) => b.sacrificeValue - a.sacrificeValue || b.score - a.score)[0]
        .move;
    if (
      (isBrilliant || isWitty) &&
      qualifying.length &&
      Math.random() < (isBrilliant ? 0.72 : 0.32)
    )
      return qualifying.sort((a, b) => b.score - a.score || b.sacrificeValue - a.sacrificeValue)[0]
        .move;
    return candidates.sort((a, b) => b.score - a.score)[0].move;
  }
  function isEndgamePosition(g) {
    const board = g.board().flat().filter(Boolean);
    const queens = board.filter((p) => p.type === "q").length;
    const material = board.reduce((n, p) => n + ({ p: 1, n: 3, b: 3, r: 5, q: 9 }[p.type] || 0), 0);
    return queens === 0 || material <= 24;
  }
  function isOpeningPhase(g) {
    return g.history().length <= 12 && !isEndgamePosition(g);
  }
  function chooseRatedMove(result, personality, elo) {
    const legal = game.moves({ verbose: true }),
      root = game.turn(),
      sign = root === "w" ? 1 : -1,
      latest = new Map();
    (result.infos || []).forEach((line) => {
      const d = line.match(/\bdepth (\d+)\b/),
        n = line.match(/\bmultipv (\d+)\b/),
        pv = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/),
        sc = line.match(/\bscore (cp|mate) (-?\d+)/);
      if (!d || !pv || !sc) return;
      const index = n ? Number(n[1]) : 1,
        depth = Number(d[1]),
        old = latest.get(index);
      if (!old || depth >= old.depth) {
        let score =
          sc[1] === "cp"
            ? Number(sc[2]) / 100
            : Number(sc[2]) > 0
              ? 100000 - Math.abs(Number(sc[2]))
              : -100000 + Math.abs(Number(sc[2]));
        if (root === "b") score = -score;
        latest.set(index, { depth, uci: pv[1], score: score * sign });
      }
    });
    let candidates = [...latest.values()]
      .map((x) => ({
        ...x,
        move: legal.find((m) => m.from + m.to + (m.promotion || "") === x.uci),
      }))
      .filter((x) => x.move);
    if (!candidates.length && result.best) {
      const move = legal.find((m) => m.from + m.to + (m.promotion || "") === result.best);
      if (move) return move;
    }
    if (!candidates.length) return legal[Math.floor(Math.random() * legal.length)];
    candidates.sort((a, b) => b.score - a.score);
    if (["gukesh", "hikaru", "magnus", "fischer"].includes(personality)) {
      const bestScoreForErrors = candidates[0].score;
      const endgame = personality === "magnus" && isEndgamePosition(game),
        opening = personality === "fischer" && isOpeningPhase(game),
        scale = (endgame ? 0.6 : 1) * (opening ? 0.2 : 1);
      const roll = Math.random(),
        inaccuracyRate =
          (personality === "magnus" ? 0.045 : personality === "fischer" ? 0.045 : 0.06) * scale,
        mistakeRate =
          (personality === "magnus" ? 0.012 : personality === "fischer" ? 0.008 : 0.018) * scale,
        blunderRate =
          (personality === "magnus" ? 0.0015 : personality === "fischer" ? 0.001 : 0.0025) * scale;
      let band = null;
      if (roll < blunderRate) band = [1.5, 2.8];
      else if (roll < blunderRate + mistakeRate) band = [0.7, 1.5];
      else if (roll < blunderRate + mistakeRate + inaccuracyRate) band = [0.25, 0.7];
      if (band) {
        const imperfect = candidates.filter((x) => {
          const loss = bestScoreForErrors - x.score;
          return loss >= band[0] && loss <= band[1];
        });
        if (imperfect.length) return imperfect[Math.floor(Math.random() * imperfect.length)].move;
      }
    }
    const baseTemperature =
      elo < 275
        ? 4.2
        : elo < 350
          ? 4.0
          : elo < 500
            ? 3.6
            : elo < 700
              ? 3.15
              : elo < 900
                ? 2.65
                : elo < 1100
                  ? 2.25
                  : elo < 1300
                    ? 1.85
                    : elo < 1500
                      ? 1.5
                      : elo < 1800
                        ? 1.15
                        : elo < 2100
                          ? 0.82
                          : elo < 2400
                            ? 0.55
                            : elo < 2700
                              ? 0.34
                              : elo < 3100
                                ? 0.19
                                : 0.07;
    const temperature =
      baseTemperature *
      (personality === "magnus" && isEndgamePosition(game)
        ? 0.55
        : personality === "fischer" && isOpeningPhase(game)
          ? 0.35
          : 1);
    const best = candidates[0].score,
      weights = candidates.map(
        (x, i) => Math.exp(Math.max(-30, (x.score - best) / temperature)) * (i === 0 ? 1 : 1)
      );
    const total = weights.reduce((a, b) => a + b, 0);
    let pick = Math.random() * total;
    for (let i = 0; i < candidates.length; i++) {
      pick -= weights[i];
      if (pick <= 0) return candidates[i].move;
    }
    return candidates[0].move;
  }
  function moveAllowsThreefold(uci) {
    const from = uci.slice(0, 2),
      to = uci.slice(2, 4),
      promotion = uci[4] || "q";
    let played = false,
      trap = false;
    try {
      const m = game.move({ from, to, promotion });
      if (!m) return true;
      played = true;
      trap = game.in_threefold_repetition();
      if (!trap) {
        const replies = game.moves({ verbose: true });
        for (const reply of replies) {
          game.move({ from: reply.from, to: reply.to, promotion: reply.promotion || "q" });
          const repetition = game.in_threefold_repetition();
          game.undo();
          if (repetition) {
            trap = true;
            break;
          }
        }
      }
    } finally {
      if (played) game.undo();
    }
    return trap;
  }
  async function avoidThreefoldTrap(preferred) {
    if (!preferred || preferred === "(none)" || !moveAllowsThreefold(preferred)) return preferred;
    try {
      const root = game.turn(),
        sign = root === "w" ? 1 : -1,
        evalNow = await engineSearch(game.fen(), 12, 20, 1),
        current = scoreFromInfo(evalNow.info, root);
      if (current === null) return preferred;
      if (current * sign <= -0.5) {
        for (const move of game.moves({ verbose: true })) {
          let played = false;
          try {
            game.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
            played = true;
            if (game.in_threefold_repetition()) return move.from + move.to + (move.promotion || "");
          } finally {
            if (played) game.undo();
          }
        }
        return preferred;
      }
      if (current * sign <= 0.25) return preferred;
      const limit = Math.min(12, game.moves().length),
        r = await engineSearch(game.fen(), 16, 20, limit),
        latest = new Map();
      (r.infos || []).forEach((line) => {
        const d = line.match(/\bdepth (\d+)\b/),
          n = line.match(/\bmultipv (\d+)\b/),
          pv = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/),
          sc = line.match(/\bscore (cp|mate) (-?\d+)/);
        if (!d || !pv || !sc) return;
        const index = n ? Number(n[1]) : 1,
          depth = Number(d[1]),
          old = latest.get(index);
        if (!old || depth >= old.depth) {
          const score =
            (sc[1] === "cp" ? Number(sc[2]) / 100 : Number(sc[2]) > 0 ? 100 : -100) * sign;
          latest.set(index, { depth, uci: pv[1], score });
        }
      });
      const alternatives = [...latest.values()].sort((a, b) => b.score - a.score);
      for (const candidate of alternatives) {
        if (!moveAllowsThreefold(candidate.uci)) return candidate.uci;
      }
      return preferred;
    } catch (e) {
      return preferred;
    }
  }
  async function chooseKingfishMove(legal) {
    const root = game.turn(),
      candidates = legal.filter((m) => game.get(m.from)?.type === "k"),
      choices = candidates.length ? candidates : legal;
    if (!choices.length) return null;
    if (choices.length === 1) return choices[0];
    const history = game.history({ verbose: true }),
      recentKingSquares = history
        .filter((m) => m.piece === "k" && m.color === root)
        .slice(-6)
        .flatMap((m) => [m.from, m.to]),
      lastKing = history
        .slice()
        .reverse()
        .find((m) => m.piece === "k" && m.color === root);
    let best = -Infinity,
      bestMoves = [];
    for (const move of choices) {
      const after = new Chess(game.fen());
      const played = after.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
      if (!played) continue;
      const result = await engineSearch(after.fen(), 10, 20, 1);
      const lines = (result.info || "")
        .split("\\n")
        .filter((line) => /\\bscore (cp|mate) -?\\d+/.test(line));
      const score = lines.length ? scoreFromInfo(lines[lines.length - 1], after.turn()) : null;
      if (score === null) continue;
      const rootScore = root === "w" ? score : -score;
      const file = "abcdefgh".indexOf(move.to[0]),
        rank = Number(move.to[1]);
      const center = 1 - (Math.abs(file - 3.5) + Math.abs(rank - 4.5)) / 7;
      const oldDistance = lastKing
        ? Math.abs(Number(lastKing.to[1]) - rank) +
          Math.abs("abcdefgh".indexOf(lastKing.to[0]) - file)
        : 0;
      let activity = center * 0.09 + (oldDistance > 0 ? 0.025 : 0);
      if (recentKingSquares.slice(0, -1).includes(move.to)) activity -= 0.18;
      if (lastKing && move.to === lastKing.from) activity -= 0.55;
      if (lastKing && move.from === lastKing.to && move.to === lastKing.from) activity -= 0.65;
      const scoreWithActivity = rootScore + activity;
      if (scoreWithActivity > best + 0.0001) {
        best = scoreWithActivity;
        bestMoves = [move];
      } else if (Math.abs(scoreWithActivity - best) <= 0.0001) bestMoves.push(move);
    }
    if (bestMoves.length) return bestMoves[Math.floor(Math.random() * bestMoves.length)];
    return choices[Math.floor(Math.random() * choices.length)];
  }
  function botDecision(personality, score, mate) {
    const neverResigns = ["blunderfish", "randomfish", "kingfish"].includes(personality);
    if (personality === "blunderfish" && (mate > 0 || score >= 5)) return "draw";
    if (!neverResigns && ((mate !== null && mate <= -5) || score <= -10)) return "resign";
    if (score <= -2 && score > -10) return "draw";
    return "play";
  }
  async function resolveBotDrawOffer(personality, offerScore) {
    const opponentScore = -offerScore;
    if (mode === "bots") {
      const accepts = opponentScore <= 0.75;
      $("engineStatus").textContent =
        botLabel(personality) +
        " offered a draw · " +
        (accepts
          ? botLabel(botTypes[game.turn() === "w" ? "b" : "w"]) + " accepts"
          : "opponent declines");
      if (accepts) {
        manualResult = "½-½";
        finishGame();
        return true;
      }
      return false;
    }
    const accepts = confirm(botLabel(personality) + " offers a draw. Accept?");
    if (accepts) {
      manualResult = "½-½";
      finishGame();
      return true;
    }
    toast("Draw offer declined.");
    return false;
  }
  function kittyOpeningMove() {
    const legal = game.moves({ verbose: true }),
      history = game.history({ verbose: true }),
      uci = (m) => m.from + m.to + (m.promotion || "");
    for (const m of legal) {
      const test = new Chess(game.fen());
      if (
        test.move({ from: m.from, to: m.to, promotion: m.promotion || "q" }) &&
        test.in_checkmate()
      )
        return uci(m);
    }
    const find = (x) => (legal.some((m) => uci(m) === x) ? x : null);
    if (history.length === 0) {
      if (game.turn() === "w") return find("e2e4");
      return null;
    }
    if (history.length === 1 && game.turn() === "b") {
      const first = history[0].from + history[0].to;
      if (first === "e2e4") return find("e7e5");
      if (first === "d2d4") return find("d7d5");
    }
    const own = game.turn(),
      home = own === "w" ? "g1" : "g8",
      other = own === "w" ? "b1" : "b8";
    const developed = history.some(
      (m) => m.color === own && m.piece === "n" && (m.from === home || m.from === other)
    );
    if (!developed) {
      const move = find(own === "w" ? "g1f3" : "g8f6");
      if (move) return move;
    }
    const second = find(own === "w" ? "b1c3" : "b8c6");
    if (second) return second;
    return null;
  }
  function kittyKnightFork(legal) {
    const offsets = [
        [1, 2],
        [2, 1],
        [2, -1],
        [1, -2],
        [-1, -2],
        [-2, -1],
        [-2, 1],
        [-1, 2],
      ],
      enemy = game.turn() === "w" ? "b" : "w",
      candidates = [];
    for (const m of legal) {
      if (m.piece !== "n") continue;
      const after = new Chess(game.fen()),
        played = after.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      if (!played) continue;
      const file = m.to.charCodeAt(0) - 97,
        rank = Number(m.to[1]),
        targets = [];
      for (const [df, dr] of offsets) {
        const f = file + df,
          r = rank + dr;
        if (f < 0 || f > 7 || r < 1 || r > 8) continue;
        const sq = String.fromCharCode(97 + f) + r,
          p = after.get(sq);
        if (!p || p.color !== enemy) continue;
        const value = { k: 8, q: 7, r: 4, b: 2, n: 2, p: 0 }[p.type] || 0;
        if (value) targets.push({ sq, type: p.type, value });
      }
      if (targets.length < 2) continue;
      const replies = after.moves({ verbose: true });
      if (replies.some((reply) => reply.to === m.to && reply.captured === "n")) continue;
      const score =
        targets.reduce((n, p) => n + p.value, 0) + (targets.some((p) => p.type === "k") ? 8 : 0);
      candidates.push({ uci: m.from + m.to + (m.promotion || ""), score });
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates.length ? candidates[0].uci : null;
  }
  async function chooseBlunderfishMove() {
    const legal = game.moves({ verbose: true });
    if (!legal.length) return null;
    const root = game.turn(),
      uci = (m) => m.from + m.to + (m.promotion || "");
    const safe = legal.filter((m) => {
      const after = new Chess(game.fen());
      after.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      return !after.in_checkmate();
    });
    const pool = safe.length ? safe : legal;
    const evalResult = await engineSearch(game.fen(), 4, 0, 1);
    const evalWhite = scoreFromInfo(evalResult.info, root);
    const advantage =
      evalWhite === null ? materialBalance(game, root) : root === "w" ? evalWhite : -evalWhite;
    if (advantage >= 5) {
      const drawMoves = [];
      for (const m of pool) {
        const after = new Chess(game.fen());
        after.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
        if (after.in_stalemate() || after.in_threefold_repetition()) {
          drawMoves.push(m);
          continue;
        }
        for (const reply of after.moves({ verbose: true })) {
          const next = new Chess(after.fen());
          next.move({ from: reply.from, to: reply.to, promotion: reply.promotion || "q" });
          if (next.in_stalemate() || next.in_threefold_repetition()) {
            drawMoves.push(m);
            break;
          }
        }
      }
      if (drawMoves.length) return uci(drawMoves[Math.floor(Math.random() * drawMoves.length)]);
    }
    const hanging = pool.filter((m) => {
      const after = new Chess(game.fen());
      after.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      return after.moves({ verbose: true }).some((reply) => reply.to === m.to && reply.captured);
    });
    const choices = hanging.length && Math.random() < 0.72 ? hanging : pool;
    return uci(choices[Math.floor(Math.random() * choices.length)]);
  }
  function botMoveUci(move) {
    return move ? move.from + move.to + (move.promotion || "") : null;
  }
  function findImmediateDrawMove(kind) {
    const legal = game.moves({ verbose: true });
    for (const move of legal) {
      const next = new Chess(game.fen()),
        played = next.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
      if (!played) continue;
      if (kind === "stalemate" ? next.in_stalemate() : next.in_draw()) return botMoveUci(move);
    }
    return null;
  }
  function findForcedDrawInTwo() {
    const legal = game.moves({ verbose: true });
    for (const move of legal) {
      const after = new Chess(game.fen());
      if (!after.move({ from: move.from, to: move.to, promotion: move.promotion || "q" })) continue;
      const replies = after.moves({ verbose: true });
      if (replies.length !== 1) continue;
      const reply = replies[0];
      if (!after.move({ from: reply.from, to: reply.to, promotion: reply.promotion || "q" }))
        continue;
      if (after.in_draw()) return botMoveUci(move);
      const finishing = after.moves({ verbose: true }).find((candidate) => {
        const finalPosition = new Chess(after.fen());
        finalPosition.move({
          from: candidate.from,
          to: candidate.to,
          promotion: candidate.promotion || "q",
        });
        return finalPosition.in_draw();
      });
      if (finishing) return botMoveUci(move);
    }
    return null;
  }
  function findForcedStalemateInTwo() {
    const legal = game.moves({ verbose: true });
    for (const move of legal) {
      const after = new Chess(game.fen());
      if (!after.move({ from: move.from, to: move.to, promotion: move.promotion || "q" })) continue;
      const replies = after.moves({ verbose: true });
      if (replies.length !== 1) continue;
      const reply = replies[0];
      if (!after.move({ from: reply.from, to: reply.to, promotion: reply.promotion || "q" }))
        continue;
      if (after.in_stalemate()) return botMoveUci(move);
      const finishing = after.moves({ verbose: true }).find((candidate) => {
        const finalPosition = new Chess(after.fen());
        finalPosition.move({
          from: candidate.from,
          to: candidate.to,
          promotion: candidate.promotion || "q",
        });
        return finalPosition.in_stalemate();
      });
      if (finishing) return botMoveUci(move);
    }
    return null;
  }
  async function chooseMatefishMove() {
    const result = await engineSearch(game.fen(), 16, 20, 1);
    return result.best && result.best !== "(none)" ? result.best : null;
  }
  async function chooseStalefishMove() {
    const immediate = findImmediateDrawMove("stalemate");
    if (immediate) return immediate;
    const forced = findForcedStalemateInTwo();
    if (forced) return forced;
    const result = await engineSearch(game.fen(), 16, 20, 1);
    return result.best && result.best !== "(none)" ? result.best : null;
  }
  async function chooseDrawfishMove() {
    const immediate = findImmediateDrawMove("draw");
    if (immediate) return immediate;
    const forced = findForcedDrawInTwo();
    if (forced) return forced;
    const result = await engineSearch(game.fen(), 16, 20, 1);
    return result.best && result.best !== "(none)" ? result.best : null;
  }
  async function engineMove() {
    if (isGameOver(game) || mode === "local" || botBusy) return;
    botBusy = true;
    $("engineStatus").textContent = botLabel(botTypes[game.turn()]) + " is thinking…";
    renderMoves();
    try {
      const personality = botTypes[game.turn()],
        botColor = game.turn();
      await ensureEngine();
      let u;
      const halfmoveClock = Number(game.fen().split(" ")[4] || 0);
      if (halfmoveClock >= 99) {
        const engineSkill = personality.startsWith("stockfish-")
          ? Math.max(0, Math.min(20, Number(personality.slice(10)) || 0))
          : 20;
        const ruleAware = await engineSearch(game.fen(), 16, engineSkill, 1);
        u = ruleAware.best;
      }
      if (halfmoveClock < 99 && personality === "claude") {
        const result = await engineSearch(game.fen(), 16, 20, 1);
        u = result.best;
      } else if (halfmoveClock < 99 && personality === "matefish") {
        u = await chooseMatefishMove();
      } else if (halfmoveClock < 99 && personality === "stalefish") {
        u = await chooseStalefishMove();
      } else if (halfmoveClock < 99 && personality === "drawfish") {
        u = await chooseDrawfishMove();
      } else if (halfmoveClock < 99 && personality === "blunderfish") {
        u = await chooseBlunderfishMove();
      } else if (halfmoveClock < 99 && personality === "kingfish") {
        const legal = game.moves({ verbose: true }),
          history = game.history();
        if (
          game.turn() === "w" &&
          history.length === 0 &&
          legal.some((m) => m.from === "e2" && m.to === "e3")
        )
          u = "e2e3";
        else if (
          game.turn() === "b" &&
          history.length === 1 &&
          history[0] === "e3" &&
          legal.some((m) => m.from === "e7" && m.to === "e6")
        )
          u = "e7e6";
        else {
          const pick = await chooseKingfishMove(legal);
          u = pick ? pick.from + pick.to + (pick.promotion || "") : null;
        }
      } else if (halfmoveClock < 99 && personality === "maya") {
        const legal = game.moves({ verbose: true });
        if (Math.random() < 0.38) {
          const pick = legal[Math.floor(Math.random() * legal.length)];
          u = pick ? pick.from + pick.to + (pick.promotion || "") : null;
        } else {
          const result = await engineSearch(game.fen(), 3, 0, Math.min(8, legal.length));
          const picked = chooseRatedMove(result, personality, 250);
          u = picked ? picked.from + picked.to + (picked.promotion || "") : result.best;
        }
      } else if (halfmoveClock < 99 && personality === "kitty") {
        const opening = kittyOpeningMove();
        if (opening) u = opening;
        else {
          const legal = game.moves({ verbose: true }),
            fork = kittyKnightFork(legal);
          if (fork) u = fork;
          else {
            const result = await engineSearch(game.fen(), 7, 5, Math.min(4, legal.length)),
              picked = chooseRatedMove(result, personality, 950);
            u = picked ? picked.from + picked.to + (picked.promotion || "") : result.best;
          }
        }
      } else if (halfmoveClock < 99 && personality === "randomfish") {
        const legal = game.moves({ verbose: true }),
          pieces = [...new Set(legal.map((m) => m.from))];
        if (pieces.length) {
          const from = pieces[Math.floor(Math.random() * pieces.length)],
            pieceMoves = legal.filter((m) => m.from === from),
            destinations = [...new Set(pieceMoves.map((m) => m.to))],
            to = destinations[Math.floor(Math.random() * destinations.length)],
            choices = pieceMoves.filter((m) => m.to === to),
            pick = choices[Math.floor(Math.random() * choices.length)];
          u = pick ? pick.from + pick.to + (pick.promotion || "") : null;
        } else u = null;
      } else if (halfmoveClock < 99) {
        const isStockfishLevel = personality.startsWith("stockfish-"),
          bookMove = isStockfishLevel ? null : chooseOpeningBookMove(personality);
        if (bookMove) u = bookMove;
        else if (personality === "stockfish" || isStockfishLevel) {
          const level = isStockfishLevel
              ? Math.max(0, Math.min(20, Number(personality.slice(10)) || 0))
              : -1,
            depth = 16,
            skill = isStockfishLevel && level < 19 ? level : 20,
            r = await engineSearch(game.fen(), depth, skill, 1);
          u = r.best;
        } else if (!["blunderfish", "brilliantfish", "levy", "witty"].includes(personality)) {
          const elo = botInfo(personality).elo,
            skill = Math.max(0, Math.min(20, Math.round((elo - 250) / 135))),
            depth =
              elo < 400
                ? 5
                : elo < 700
                  ? 6
                  : elo < 1100
                    ? 7
                    : elo < 1500
                      ? 8
                      : elo < 1900
                        ? 9
                        : elo < 2300
                          ? 10
                          : elo < 2700
                            ? 12
                            : 14,
            searchDepth =
              clockEnabled && clockRemaining[botColor] < 10000
                ? Math.min(6, depth)
                : clockEnabled && clockRemaining[botColor] < 30000
                  ? Math.min(8, depth)
                  : clockEnabled && clockRemaining[botColor] < 60000
                    ? Math.min(10, depth)
                    : personality === "magnus" && isEndgamePosition(game)
                      ? 16
                      : depth,
            multi = Math.min(elo < 1100 ? 2 : elo < 1900 ? 3 : 4, game.moves().length),
            r = await engineSearch(game.fen(), searchDepth, skill, multi),
            picked = chooseRatedMove(r, personality, elo);
          u = picked ? picked.from + picked.to + (picked.promotion || "") : r.best;
        } else {
          const m = await chooseJokeMove(personality);
          u = m ? m.from + m.to + (m.promotion || "") : null;
        }
      }
      if (isGameOver(game) || manualResult) {
        botBusy = false;
        return;
      }
      if (!u || u === "(none)" || u === "0000") throw new Error("Engine did not return a move");
      if (!["randomfish", "blunderfish", "stalefish", "drawfish"].includes(personality))
        u = await avoidThreefoldTrap(u);
      const move = glideMove(u.slice(0, 2), u.slice(2, 4), () =>
        game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })
      );
      if (move) {
        clockMoveCompleted(botColor);
        selected = null;
      }
      if (move) {
        let dialogue = null;
        if (personality === "witty") {
          const alienLine = HISTORICAL_BOT_OPENINGS.witty.find(
            (line) => line.name === "Alien Gambit"
          );
          const playedLine = game
            .history({ verbose: true })
            .map((m) => m.from + m.to + (m.promotion || ""));
          if (
            alienLine &&
            playedLine.length === alienLine.moves.length &&
            alienLine.moves.every((uci, i) => uci === playedLine[i])
          )
            dialogue = "Alien gambittt!";
        }
        if (!dialogue) dialogue = botDialogue(personality, move);
        if (dialogue) showBotDialogue(botColor, dialogue);
      }
      botBusy = false;
      if (isGameOver(game)) finishGame();
      else if (pendingPremoves.length && mode === "bot" && game.turn() !== botSide) {
        const pending = pendingPremoves.shift();
        const legal = game
          .moves({ square: pending.from, verbose: true })
          .find((m) => m.to === pending.to);
        if (legal) {
          const played = game.move({
            from: pending.from,
            to: pending.to,
            promotion: pending.promotion || "q",
          });
          if (played) {
            playMoveSound(played);
            selected = null;
            renderMoves();
            if (isGameOver(game)) finishGame();
          }
        } else {
          pendingPremoves = [];
          toast("Premove was no longer legal.");
          renderMoves();
        }
        if (!isGameOver(game)) {
          clockMoveCompleted(game.turn() === "w" ? "b" : "w");
          scheduleBot();
        }
      } else if (mode === "bots") scheduleBot();
      else $("engineStatus").textContent = "Stockfish · Strength " + botStrength + "/20";
    } catch (e) {
      botBusy = false;
      $("engineStatus").textContent = e.message;
      toast(e.message);
    }
  }

  function clockText(ms) {
    ms = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(ms / 60)).padStart(2, "0") + ":" + String(ms % 60).padStart(2, "0");
  }
  function renderClocks() {
    for (const color of ["w", "b"]) {
      const el = $(color === "w" ? "whiteClock" : "blackClock");
      if (!el) continue;
      el.classList.toggle("hidden", !clockEnabled);
      el.classList.toggle(
        "active",
        clockEnabled && game && game.turn() === color && !isGameOver(game) && !manualResult
      );
      el.textContent = clockText(clockRemaining[color]);
    }
  }
  function syncClock() {
    if (!clockEnabled || !game) return;
    const now = Date.now(),
      elapsed = Math.max(0, now - clockLastAt);
    clockRemaining[clockTurn] = Math.max(0, clockRemaining[clockTurn] - elapsed);
    clockLastAt = now;
    if (clockRemaining[clockTurn] <= 0) {
      manualResult = clockTurn === "w" ? "0-1" : "1-0";
      manualResultReason = "flagged";
      clearInterval(clockTimer);
      clockTimer = null;
      finishGame();
    }
    renderClocks();
  }
  function clockMoveCompleted(mover) {
    if (!clockEnabled) return;
    syncClock();
    if (clockRemaining[mover] <= 0) return;
    clockRemaining[mover] += clockIncrement;
    clockTurn = game.turn();
    clockLastAt = Date.now();
    renderClocks();
  }
  function startLocalClock() {
    const selectedTime = $("localTimeControl").value,
      value = selectedTime.split("+");
    const ultraControls = new Set([
      "30s+1s",
      "30s+0s",
      "15s+2s",
      "15s+0s",
      "30+1",
      "30+0",
      "15+2",
      "15+0",
    ]);
    const parseClockPart = (part, defaultUnit = "s") => {
      const match = String(part).match(/^(\d+)(s|m|h)?$/);
      if (!match) return 0;
      const amount = Number(match[1]),
        unit = match[2] || defaultUnit;
      return amount * (unit === "h" ? 3600 : unit === "m" ? 60 : 1);
    };
    // Ordinary controls (1+0, 3+2, 5+0, etc.) are minutes.
    // The explicitly listed ultrabullet controls are seconds.
    const baseDefaultUnit = ultraControls.has(selectedTime) ? "s" : "m";
    const seconds = value[0] === "inf" ? 0 : parseClockPart(value[0], baseDefaultUnit);
    currentTimeControl = $("timeControlEnabled").checked ? selectedTime : null;
    clockEnabled = !!currentTimeControl && seconds > 0;
    // Chess increments are seconds unless an explicit unit is supplied.
    clockIncrement = parseClockPart(value[1] || "0", "s") * 1000;
    clockRemaining = { w: seconds * 1000, b: seconds * 1000 };
    clockTurn = game.turn();
    clockLastAt = Date.now();
    renderClocks();
    if (clockEnabled && seconds > 0) {
      clockTimer = setInterval(() => {
        syncClock();
        if (clockRemaining.w <= 0 || clockRemaining.b <= 0) {
          clearInterval(clockTimer);
          clockTimer = null;
        }
      }, 100);
    }
  }
  $("timeControlEnabled").onchange = () => {
    $("localTimeControl").disabled = !$("timeControlEnabled").checked;
  };
  function resultOf(g) {
    if (manualResult) return manualResult;
    if (g.in_checkmate()) return g.turn() === "w" ? "0-1" : "1-0";
    if (isDeadPosition(g) || g.in_draw()) return "½-½";
    return "*";
  }
  function saveCurrent() {
    if (!game.history().length && startFen === new Chess().fen()) {
      toast("Play at least one move or load a custom FEN before saving.");
      return;
    }
    const h = game.history({ verbose: true }),
      a = getSaved(),
      record = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: $("gameName").value.trim().slice(0, 200) || "Untitled game",
        date: new Date().toISOString(),
        mode,
        white: $("whiteName").textContent,
        black: $("blackName").textContent,
        whiteAvatar: $("whiteAvatar").querySelector("img")?.src || null,
        blackAvatar: $("blackAvatar").querySelector("img")?.src || null,
        whiteElo: currentRatings.w,
        blackElo: currentRatings.b,
        result: resultOf(game),
        timeControl: currentTimeControl,
        startFen,
        moves: h.map((m) => ({
          from: m.from,
          to: m.to,
          san: m.san,
          promotion: m.promotion || null,
        })),
        analysis: null,
      };
    a.unshift(record);
    setSaved(a);
    $("gameName").value = "";
    toast("Game saved.");
  }
  async function renderSaved(syncRankedGames = true) {
    const box = $("savedGames");
    if (!box) return;
    if (syncRankedGames) {
      box.innerHTML = '<div class="empty">Loading saved games…</div>';
      let saved = getSaved();
      try {
        const response = await fetch("/api/my-ranked-games", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (response.ok) {
          const data = await response.json();
          for (const g of data.games || []) {
            const duplicate = saved.some((x) =>
              g.rankedMatchId ? x.rankedMatchId === g.rankedMatchId : x.id === g.id
            );
            if (!duplicate) saved.unshift(g);
          }
          setSaved(saved);
        }
      } catch (e) {
        console.warn("Could not sync ranked games:", e);
      }
    }
    const sort = $("savedSort")?.value || "newest";
    const rankedOnly = $("savedFilterRanked")?.checked;
    const analyzedOnly = $("savedFilterAnalyzed")?.checked;
    const brilliantOnly = $("savedFilterBrilliants")?.checked;
    const greatOnly = $("savedFilterGreats")?.checked;
    let games = getSaved().filter((g) => {
      const analysis = g.analysis;
      const results = Array.isArray(analysis)
        ? analysis
        : Array.isArray(analysis?.moves)
          ? analysis.moves
          : [];
      const grades = results.map((m) =>
        String(m?.grade || m?.classification || m?.category || "").toLowerCase()
      );
      const isRanked = !!(
        g.rankedMatchId ||
        g.ranked === true ||
        g.mode === "ranked" ||
        g.gameType === "ranked"
      );
      const isAnalyzed = !!analysis && results.length > 0;
      if (rankedOnly && !isRanked) return false;
      if (analyzedOnly && !isAnalyzed) return false;
      if (brilliantOnly && !grades.includes("brilliant")) return false;
      if (greatOnly && !grades.includes("great")) return false;
      return true;
    });
    games.sort((x, y) => {
      if (sort === "oldest") return new Date(x.date || 0) - new Date(y.date || 0);
      if (sort === "moves-desc") return (y.moves?.length || 0) - (x.moves?.length || 0);
      if (sort === "moves-asc") return (x.moves?.length || 0) - (y.moves?.length || 0);
      return new Date(y.date || 0) - new Date(x.date || 0);
    });
    box.innerHTML = "";
    if (!games.length) {
      box.innerHTML = getSaved().length
        ? '<div class="empty">No games match these filters</div>'
        : '<div class="empty">No saved games</div>';
      return;
    }
    games.forEach((g) => {
      const b = document.createElement("button");
      b.className = "saved-item";
      const r = document.createElement("span");
      r.className = "saved-result";
      r.textContent = g.result === "1-0" ? "♔" : g.result === "0-1" ? "♚" : "½";
      const info = document.createElement("span");
      info.className = "saved-info";
      const title = document.createElement("strong");
      title.textContent = g.name || "Untitled game";
      const meta = document.createElement("small");
      meta.textContent =
        (g.white || "White") +
        " vs " +
        (g.black || "Black") +
        " · " +
        (g.date ? new Date(g.date).toLocaleDateString() : "Unknown date") +
        " · " +
        (g.moves?.length || 0) +
        " plies" +
        (g.analysis ? " · Analyzed" : "") +
        (g.rankedMatchId || g.ranked === true || g.mode === "ranked" || g.gameType === "ranked"
          ? " · Ranked"
          : "");
      info.append(title, meta);
      b.append(r, info);
      if (!g.rankedMatchId) {
        const del = document.createElement("button");
        del.className = "subtle";
        del.textContent = "×";
        del.title = "Delete saved game";
        del.style.cssText = "background:transparent;color:var(--muted);font-size:20px;padding:6px";
        del.onclick = (e) => {
          e.stopPropagation();
          if (confirm("Delete this saved game?")) {
            setSaved(getSaved().filter((x) => x.id !== g.id));
            renderSaved(false);
          }
        };
        b.append(del);
      }
      b.onclick = () => openReview(g.id);
      box.appendChild(b);
    });
  }
  function bindSavedGameControls() {
    const ids = [
      "savedSort",
      "savedFilterRanked",
      "savedFilterAnalyzed",
      "savedFilterBrilliants",
      "savedFilterGreats",
    ];
    ids.forEach((id) => {
      const control = $(id);
      if (!control) return;
      control.onchange = () => renderSaved(false);
      control.oninput = () => renderSaved(false);
    });
  }
  bindSavedGameControls();
  function setChessTitle(el, title, name) {
    if (!el) return;
    el.textContent = name || "Player";
    const value = String(title || "")
      .trim()
      .toUpperCase();
    if (!value) return;
    const badge = document.createElement("span");
    badge.className = "chess-title-badge";
    badge.textContent = value;
    badge.setAttribute("aria-label", value + " chess title");
    badge.title = value;
    el.prepend(badge);
  }
  function openReview(id, deferAnalysis = false) {
    const savedRecord = getSaved().find((g) => g.id === id);
    const isSavedGame = !!savedRecord;
    const isAdminGame = !!(window.__chessiteAdminRecord && window.__chessiteAdminRecord.id === id);
    const canAnalyze = isSavedGame || isAdminGame;
    reviewGame =
      savedRecord ||
      (window.__chessitePublicRecord && window.__chessitePublicRecord.id === id
        ? window.__chessitePublicRecord
        : null) ||
      (window.__chessiteAdminRecord && window.__chessiteAdminRecord.id === id
        ? window.__chessiteAdminRecord
        : null);
    if (!reviewGame) return;
    if (sanitizeSavedGameAnalysis(reviewGame)) {
      if (isSavedGame) {
        const all = getSaved();
        const index = all.findIndex((g) => g.id === reviewGame.id);
        if (index >= 0) {
          all[index].analysis = reviewGame.analysis;
          all[index].variations = reviewGame.variations;
          setSaved(all);
        }
      }
      if (reviewGame.publicId && reviewGame.ownerToken) {
        syncPublishedGame(reviewGame).catch((e) =>
          console.warn("Could not update public game:", e)
        );
      }
    }
    reviewArrows = [];
    reviewCircles = [];
    manualMoveFlairs = Object.create(null);
    reviewMoves = reviewGame.moves || [];
    reviewPly = 0;
    activeVariationId = null;
    variationPly = 0;
    selected = null;
    reviewGame.variations = reviewGame.variations || [];
    if (reviewGame.mode === "import" && (!reviewGame.whiteElo || !reviewGame.blackElo)) {
      const tags = {};
      String(reviewGame.pgn || "").replace(
        /^\s*\[(WhiteElo|BlackElo)\s+"([^"]+)"\]/gim,
        (_, k, v) => {
          tags[k] = v;
        }
      );
      reviewGame.whiteElo = reviewGame.whiteElo || readGameElo(reviewGame.pgn, tags, "w");
      reviewGame.blackElo = reviewGame.blackElo || readGameElo(reviewGame.pgn, tags, "b");
      if (reviewGame.whiteElo || reviewGame.blackElo) {
        const all = getSaved(),
          idx = all.findIndex((g) => g.id === reviewGame.id);
        if (idx >= 0) {
          all[idx].whiteElo = reviewGame.whiteElo;
          all[idx].blackElo = reviewGame.blackElo;
          setSaved(all);
        }
      }
    }
    reviewResults = reviewGame.analysis?.moves || [];
    $("reviewTitle").textContent = reviewGame.name;
    $("editPlayers").classList.toggle("hidden", !isSavedGame);
    $("playerEditPanel").classList.add("hidden");
    $("publishGame").textContent = reviewGame.publicId ? "Copy public link" : "Publish game";
    $("unpublishGame").classList.toggle("hidden", !reviewGame.publicId || !reviewGame.ownerToken);
    $("unpublishGame").onclick = unpublishCurrentGame;
    $("publishStatus").textContent = reviewGame.publicId
      ? "Published · " + location.origin + "/game.html?id=" + reviewGame.publicId
      : "Publish a shareable replay with move classifications.";
    refreshPublicGameActions();
    $("publishGame").onclick = reviewGame.publicId
      ? async () => {
          const link = location.origin + "/game.html?id=" + reviewGame.publicId;
          try {
            await navigator.clipboard.writeText(link);
            toast("Public game link copied.");
          } catch {
            prompt("Copy this public game link:", link);
          }
        }
      : publishCurrentGame;
    setChessTitle($("reviewWhite"), reviewGame.whiteTitle, reviewGame.white || "White");
    setChessTitle($("reviewBlack"), reviewGame.blackTitle, reviewGame.black || "Black");
    setPlayerAvatar("w", reviewGame.whiteAvatar || null, reviewGame.white || "White", true);
    setPlayerAvatar("b", reviewGame.blackAvatar || null, reviewGame.black || "Black", true);
    $("reviewWhiteElo").textContent = reviewGame.whiteElo
      ? "· " + reviewGame.whiteElo + " Elo"
      : "";
    $("reviewBlackElo").textContent = reviewGame.blackElo
      ? "· " + reviewGame.blackElo + " Elo"
      : "";
    setChessTitle($("whiteAccuracyName"), reviewGame.whiteTitle, reviewGame.white || "White");
    setChessTitle($("blackAccuracyName"), reviewGame.blackTitle, reviewGame.black || "Black");
    $("reviewResult").textContent = "Result · " + (reviewGame.result || "*");
    const tc = reviewGame.timeControl || null;
    $("reviewTimeControl").textContent = tc
      ? "Time control · " + (tc === "inf" ? "Infinite" : tc.replace("+", " + "))
      : "No time control";
    $("reviewTimeControl").classList.toggle("hidden", !tc);
    show("review");
    $("analysisStatus").classList.toggle("hidden", !canAnalyze);
    $("analysisStatus")
      .parentElement.querySelector(".progress")
      .classList.toggle("hidden", !canAnalyze);
    $("engineLine").classList.toggle("hidden", !canAnalyze);
    $("reanalyze").parentElement.classList.toggle("hidden", !canAnalyze);
    $("reanalyze").textContent = reviewGame.analysis ? "Analyze again" : "Analyze game";
    $("cancelAnalysis").textContent = "Stop analysis";
    $("cancelAnalysis").classList.toggle("hidden", !canAnalyze);
    if (canAnalyze) {
      renderReview();
      if (reviewGame.analysis) {
        showAnalysis(reviewGame.analysis);
        $("analysisStatus").textContent = isAdminGame
          ? "Analysis loaded for this admin session."
          : "Saved analysis loaded. No engine run needed.";
        $("analysisProgress").style.width = "100%";
      } else {
        clearAnalysisUI();
        if (!deferAnalysis) runAnalysis();
      }
    } else {
      reviewResults = reviewGame.analysis?.moves || [];
      renderReview();
      if (reviewGame.analysis) showAnalysis(reviewGame.analysis);
      else {
        $("analysisStatus").textContent = "";
        $("analysisProgress").style.width = "0%";
        $("engineLine").textContent = "";
      }
    }
  }
  let editedWhiteAvatar = null,
    editedBlackAvatar = null;
  function previewEditAvatar(side, src, name) {
    const el = $("edit" + (side === "w" ? "White" : "Black") + "AvatarPreview");
    el.innerHTML = "";
    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = "";
      el.appendChild(img);
    } else el.textContent = (String(name || "?").trim()[0] || "?").toUpperCase();
  }
  function loadEditAvatar(side, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Choose an image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast("Image must be 8 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas"),
          scale = Math.min(1, 256 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL("image/png");
        if (side === "w") editedWhiteAvatar = data;
        else editedBlackAvatar = data;
        previewEditAvatar(
          side,
          data,
          side === "w" ? $("editWhiteName").value : $("editBlackName").value
        );
      };
      img.onerror = () => toast("Could not read that image.");
      img.src = reader.result;
    };
    reader.onerror = () => toast("Could not read that image.");
    reader.readAsDataURL(file);
  }
  $("editWhiteAvatarFile").onchange = (e) => loadEditAvatar("w", e.target.files[0]);
  $("editBlackAvatarFile").onchange = (e) => loadEditAvatar("b", e.target.files[0]);
  $("clearWhiteAvatar").onclick = () => {
    editedWhiteAvatar = null;
    previewEditAvatar("w", null, $("editWhiteName").value);
  };
  $("clearBlackAvatar").onclick = () => {
    editedBlackAvatar = null;
    previewEditAvatar("b", null, $("editBlackName").value);
  };
  function beginPlayerEdit() {
    if (!reviewGame) return;
    const saved = getSaved().some((g) => g.id === reviewGame.id);
    $("editPlayers").classList.toggle("hidden", !saved);
    if (!saved) return;
    $("editGameTitle").value = reviewGame.name || "Untitled game";
    $("editWhiteName").value = reviewGame.white || "White";
    $("editBlackName").value = reviewGame.black || "Black";
    $("editWhiteTitle").value = reviewGame.whiteTitle || "";
    $("editBlackTitle").value = reviewGame.blackTitle || "";
    $("editWhiteElo").value = reviewGame.whiteElo ?? "";
    $("editBlackElo").value = reviewGame.blackElo ?? "";
    editedWhiteAvatar = reviewGame.whiteAvatar || null;
    editedBlackAvatar = reviewGame.blackAvatar || null;
    $("editWhiteAvatarFile").value = "";
    $("editBlackAvatarFile").value = "";
    previewEditAvatar("w", editedWhiteAvatar, reviewGame.white);
    previewEditAvatar("b", editedBlackAvatar, reviewGame.black);
    $("playerEditPanel").classList.remove("hidden");
  }
  function savePlayerEdits() {
    if (!reviewGame) return;
    const all = getSaved(),
      idx = all.findIndex((g) => g.id === reviewGame.id);
    if (idx < 0) {
      toast("Only games in your saved-game library can be edited.");
      return;
    }
    const number = (id) => {
      const raw = $(id).value.trim();
      if (raw === "") return null;
      const value = Number(raw);
      if (!Number.isSafeInteger(value)) {
        throw new Error("Elo must be a whole number.");
      }
      return value;
    };
    try {
      const g = all[idx];
      g.name = $("editGameTitle").value.trim().slice(0, 200) || "Untitled game";
      g.white = $("editWhiteName").value.trim() || "White";
      g.black = $("editBlackName").value.trim() || "Black";
      g.whiteTitle = $("editWhiteTitle").value.trim().toUpperCase();
      g.blackTitle = $("editBlackTitle").value.trim().toUpperCase();
      g.whiteElo = number("editWhiteElo");
      g.blackElo = number("editBlackElo");
      g.whiteAvatar = editedWhiteAvatar;
      g.blackAvatar = editedBlackAvatar;
      reviewGame = g;
      setSaved(all);
      $("reviewTitle").textContent = g.name;
      setPlayerAvatar("w", g.whiteAvatar, g.white, true);
      setPlayerAvatar("b", g.blackAvatar, g.black, true);
      setChessTitle($("reviewWhite"), g.whiteTitle, g.white);
      setChessTitle($("reviewBlack"), g.blackTitle, g.black);
      $("reviewWhiteElo").textContent = g.whiteElo !== null ? "· " + g.whiteElo + " Elo" : "";
      $("reviewBlackElo").textContent = g.blackElo !== null ? "· " + g.blackElo + " Elo" : "";
      setChessTitle($("whiteAccuracyName"), g.whiteTitle, g.white);
      setChessTitle($("blackAccuracyName"), g.blackTitle, g.black);
      if (g.publicId && g.ownerToken)
        syncPublishedGame(g).catch((e) =>
          toast("Saved locally; public copy could not sync: " + e.message)
        );
      $("playerEditPanel").classList.add("hidden");
      toast("Game details updated.");
    } catch (e) {
      toast(e.message);
    }
  }
  $("editPlayers").onclick = () => {
    $("playerEditPanel").classList.contains("hidden")
      ? beginPlayerEdit()
      : $("playerEditPanel").classList.add("hidden");
  };
  $("savePlayerEdits").onclick = savePlayerEdits;
  $("cancelPlayerEdits").onclick = () => $("playerEditPanel").classList.add("hidden");
  function replayAt(ply) {
    const start = reviewGame && reviewGame.startFen ? reviewGame.startFen : undefined;
    let g;
    try {
      g = new Chess(start);
    } catch (error) {
      throw new Error("Invalid saved starting FEN: " + ((error && error.message) || error));
    }
    for (let i = 0; i < ply; i++) {
      const m = reviewMoves[i];
      if (!m || !m.from || !m.to)
        throw new Error("Saved game has an incomplete move at ply " + (i + 1) + ".");
      const expectedColor = g.turn(),
        played = g.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      if (!played)
        throw new Error(
          "Saved move " +
            (i + 1) +
            " (" +
            (m.san || m.from + "-" + m.to) +
            ") is illegal from the recorded starting position. Replay stopped at " +
            g.fen() +
            "."
        );
      if (m.color && m.color !== expectedColor)
        throw new Error(
          "Saved move " +
            (i + 1) +
            " has the wrong side recorded: expected " +
            expectedColor +
            ", found " +
            m.color +
            "."
        );
      if (m.san && played.san !== m.san)
        throw new Error(
          "Saved move " +
            (i + 1) +
            " SAN mismatch: stored " +
            m.san +
            ", replayed " +
            played.san +
            "."
        );
    }
    return g;
  }
  function getVariation(id) {
    return (reviewGame?.variations || []).find((v) => v.id === id) || null;
  }
  function variationPosition(v, ply) {
    const g = new Chess(v && v.startFen ? v.startFen : reviewGame.startFen);
    for (let i = 0; v && i < Math.min(ply, v.moves.length); i++) {
      const m = v.moves[i];
      const played = g.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
      if (!played) break;
    }
    return g;
  }
  function persistVariations() {
    if (!reviewGame) return;
    const all = getSaved(),
      idx = all.findIndex((x) => x.id === reviewGame.id);
    if (idx >= 0) {
      all[idx].variations = reviewGame.variations || [];
      setSaved(all);
      reviewGame = all[idx];
      if (reviewGame.publicId && reviewGame.ownerToken)
        syncPublishedGame(reviewGame).catch((e) =>
          toast("Saved locally; public copy could not sync: " + e.message)
        );
    }
  }
  function canEditGameNotes() {
    return !!(reviewGame && getSaved().some((x) => x.id === reviewGame.id));
  }
  function saveMoveNote(branch, index, value) {
    if (branch) {
      const v = getVariation(activeVariationId);
      if (!v || !v.moves[index]) return;
      v.moves[index].note = value;
      persistVariations();
      return;
    }
    if (!reviewGame || !reviewGame.moves || !reviewGame.moves[index]) return;
    reviewGame.moves[index].note = value;
    const all = getSaved(),
      idx = all.findIndex((x) => x.id === reviewGame.id);
    if (idx >= 0) {
      all[idx].moves = reviewGame.moves;
      setSaved(all);
      if (reviewGame.publicId && reviewGame.ownerToken)
        syncPublishedGame(reviewGame).catch((e) =>
          toast("Note saved locally; public copy could not sync: " + e.message)
        );
    }
  }
  function renderVariationPicker() {
    const select = $("variationSelect");
    if (!select) return;
    select.innerHTML = '<option value="">Original game</option>';
    (reviewGame?.variations || []).forEach((v) => {
      const o = document.createElement("option");
      o.value = v.id;
      o.textContent = v.name;
      select.appendChild(o);
    });
    select.value = activeVariationId || "";
    const active = !!activeVariationId;
    $("variationPrev").disabled = !active || variationPly === 0;
    $("variationNext").disabled =
      !active || variationPly >= (getVariation(activeVariationId) || { moves: [] }).moves.length;
    $("variationReturn").disabled = !active;
    $("deleteVariation").disabled = !active;
  }
  function createVariation() {
    if (!reviewGame) return;
    const parent = activeVariationId ? getVariation(activeVariationId) : null;
    const base = parent ? variationPosition(parent, variationPly) : replayAt(reviewPly);
    if (base.game_over()) {
      toast("This position is already over.");
      return;
    }
    if (!reviewGame.variations) reviewGame.variations = [];
    const id = "var-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const v = {
      id,
      name: "Variation " + (reviewGame.variations.length + 1),
      parentId: activeVariationId || null,
      parentPly: activeVariationId ? variationPly : reviewPly,
      startFen: base.fen(),
      moves: [],
    };
    reviewGame.variations.push(v);
    activeVariationId = id;
    variationPly = 0;
    selected = null;
    variationSelected = null;
    persistVariations();
    renderReview();
    $("variationStatus").textContent =
      "New branch created from " +
      (parent ? "the selected variation position" : "move " + reviewPly) +
      ". Play either side's legal moves.";
    evaluateVariation();
  }
  async function exploreBrilliantVariation(ply, result) {
    if (!reviewGame || !result || result.grade !== "Brilliant") return;
    const sacrifice = reviewMoves[ply],
      before = replayAt(ply);
    if (!sacrifice || before.game_over()) return;
    const afterSacrifice = new Chess(before.fen());
    const playedSacrifice = afterSacrifice.move({
      from: sacrifice.from,
      to: sacrifice.to,
      promotion: sacrifice.promotion || "q",
    });
    if (!playedSacrifice) return;
    if (
      !confirm(
        "Build two demonstrations of " +
          sacrifice.san +
          "?\n\nChessite will generate one line where the opponent accepts the sacrifice and one where they decline it, then show the strongest continuation it can find for each. Both lines will be saved as separate variations."
      )
    )
      return;
    const status = $("variationStatus");
    status.textContent = "Searching for acceptance and refusal lines…";
    try {
      await ensurePostGameEngine();
      const depth = 19,
        search = await postGameSearch(afterSacrifice.fen(), depth, 24),
        latest = new Map();
      for (const info of search.infos || []) {
        const d = info.match(/\bdepth (\d+)/),
          mp = info.match(/\bmultipv (\d+)/),
          sc = info.match(/\bscore (cp|mate) (-?\d+)/),
          pv = info.match(/\bpv ((?:[a-h][1-8][a-h][1-8][qrbn]?\s*)+)/);
        if (!d || !mp || !sc || !pv) continue;
        const rank = Number(mp[1]),
          level = Number(d[1]),
          prior = latest.get(rank);
        if (prior && prior.depth > level) continue;
        let score = sc[1] === "cp" ? Number(sc[2]) / 100 : Number(sc[2]) > 0 ? 100 : -100;
        if (afterSacrifice.turn() === "b") score = -score;
        latest.set(rank, { rank, depth: level, score, pv: pv[1].trim().split(/\s+/) });
      }
      const lines = [...latest.values()].sort((x, y) => x.rank - y.rank);
      if (!lines.length) throw new Error("Stockfish returned no usable principal variations.");
      const sacrificedPiece = before.get(sacrifice.from),
        sacrificeSign = before.turn() === "w" ? 1 : -1;
      const classifyReply = (line) => {
        const u = line.pv[0];
        if (!u) return null;
        const reply = new Chess(afterSacrifice.fen()),
          m = reply.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
        if (!m) return null;
        const accepts = !!(
          m.to === sacrifice.to &&
          m.captured &&
          sacrificedPiece &&
          m.captured === sacrificedPiece.type
        );
        return { line, accepts };
      };
      const candidates = lines.map(classifyReply).filter(Boolean);
      const accepted = candidates
        .filter((x) => x.accepts)
        .sort((x, y) => y.line.score * sacrificeSign - x.line.score * sacrificeSign)[0];
      const declined = candidates
        .filter((x) => !x.accepts)
        .sort((x, y) => y.line.score * sacrificeSign - x.line.score * sacrificeSign)[0];
      if (!accepted && !declined) throw new Error("Stockfish did not return legal reply lines.");
      if (!reviewGame.variations) reviewGame.variations = [];
      const created = [];
      const build = (entry, label) => {
        if (!entry) return;
        const chosen = entry.line,
          demo = new Chess(afterSacrifice.fen());
        const moves = [
          {
            from: playedSacrifice.from,
            to: playedSacrifice.to,
            san: playedSacrifice.san,
            promotion: playedSacrifice.promotion || null,
            color: before.turn(),
          },
        ];
        let stopReason = "Reached the demonstration line limit.";
        for (let i = 0; i < chosen.pv.length && i < 30; i++) {
          const u = chosen.pv[i],
            m = demo.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" });
          if (!m) break;
          moves.push({
            from: m.from,
            to: m.to,
            san: m.san,
            promotion: m.promotion || null,
            color: m.color,
          });
          if (demo.game_over()) {
            stopReason = demo.in_checkmate()
              ? "The line ends in checkmate."
              : "The line reaches a terminal draw.";
            break;
          }
          if (i >= 9 && chosen.score * sacrificeSign >= 3) {
            stopReason =
              "The engine's continuation confirms a substantial advantage for the sacrificer.";
            break;
          }
        }
        if (moves.length < 2) return;
        const id = "var-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const v = {
          id,
          name: "Brilliant · " + label + " · " + sacrifice.san,
          parentId: null,
          parentPly: ply,
          startFen: before.fen(),
          moves,
          brilliantContext: {
            ply: ply + 1,
            move: sacrifice.san,
            reply: moves[1].san,
            replyWasCapture: entry.accepts,
            branch: label,
            depth: chosen.depth,
            score: chosen.score,
            stopReason,
            automatic: true,
          },
        };
        reviewGame.variations.push(v);
        created.push(v);
      };
      build(accepted, "Opponent takes");
      build(declined, "Opponent declines");
      if (!created.length)
        throw new Error("Stockfish did not provide usable continuations for either branch.");
      activeVariationId = created[0].id;
      variationPly = created[0].moves.length;
      reviewPly = ply + created[0].moves.length;
      selected = null;
      variationSelected = null;
      persistVariations();
      renderReview();
      const summary = created
        .map(
          (v) =>
            v.name +
            ": " +
            v.moves
              .slice(1)
              .map((m) => m.san)
              .join(" ")
        )
        .join(" | ");
      status.textContent = "Generated " + created.length + " branch(es): " + summary;
      try {
        await evaluateVariation();
      } catch (e) {
        status.textContent += " · Branch evaluation unavailable: " + e.message;
      }
      status.textContent =
        "Generated " +
        created.length +
        " separate demonstrations. " +
        summary +
        " · Select each saved variation to compare the opponent taking versus declining the sacrifice.";
    } catch (error) {
      status.textContent =
        "Could not build the demonstrations: " + ((error && error.message) || error);
      toast("Brilliant demonstration failed.");
    }
  }
  function clickVariationSquare(sq) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const v = getVariation(activeVariationId);
    if (!v) return;
    const g = variationPosition(v, variationPly);
    if (g.game_over()) return;
    const p = g.get(sq);
    if (selected) {
      const m = g.moves({ square: selected, verbose: true }).find((x) => x.to === sq);
      if (m) {
        if (m.flags.includes("p")) {
          variationPromotion(selected, sq);
          return;
        }
        playVariationMove(selected, sq);
        return;
      }
    }
    if (p && p.color === g.turn()) {
      selected = sq;
      renderReview();
      return;
    }
    selected = null;
    renderReview();
  }
  function variationPromotion(from, to) {
    const g = variationPosition(getVariation(activeVariationId), variationPly);
    $("promotionChoices").innerHTML = "";
    ["q", "r", "b", "n"].forEach((t) => {
      const b = document.createElement("button");
      b.textContent = glyph[g.turn()][t];
      b.onclick = () => {
        $("promotion").classList.add("hidden");
        playVariationMove(from, to, t);
      };
      $("promotionChoices").appendChild(b);
    });
    $("promotion").classList.remove("hidden");
  }
  function playVariationMove(from, to, promotion) {
    const v = getVariation(activeVariationId);
    if (!v) return;
    const g = variationPosition(v, variationPly);
    const m = g.move({ from, to, promotion: promotion || "q" });
    if (!m) {
      toast("That move is illegal.");
      return;
    }
    v.moves = v.moves.slice(0, variationPly);
    v.moves.push({ from: m.from, to: m.to, san: m.san, promotion: m.promotion || null });
    v.analysis = null;
    variationPly = v.moves.length;
    selected = null;
    persistVariations();
    $("variationStatus").textContent = v.name + " · " + positionStatus(g);
    renderReview();
    evaluateVariation();
  }
  async function evaluateVariation() {
    const v = getVariation(activeVariationId);
    if (!v) {
      $("variationStatus").textContent = "Select a variation first.";
      return;
    }
    const token = ++variationAnalysisToken,
      total = v.moves.length + 1,
      depth = 14;
    v.analysis = v.analysis && v.analysis.length === total ? v.analysis : [];
    $("variationStatus").textContent = "Evaluating " + v.name + " · 0 / " + total + " positions…";
    persistVariations();
    try {
      await ensureEngine();
      for (let i = 0; i < total; i++) {
        if (token !== variationAnalysisToken || getVariation(activeVariationId)?.id !== v.id)
          return;
        const g = variationPosition(v, i),
          fen = g.fen();
        if (v.analysis[i] && v.analysis[i].fen === fen && v.analysis[i].white) continue;
        const r = terminalAnalysisResult(fen, depth) || (await engineSearch(fen, depth, 20, 1));
        const score = scoreFromResult(r, g.turn()),
          mate = mateFromResult(r, g.turn());
        const best = new Chess(fen),
          bm =
            r.best && r.best !== "(none)"
              ? best.move({
                  from: r.best.slice(0, 2),
                  to: r.best.slice(2, 4),
                  promotion: r.best[4] || "q",
                })
              : null;
        v.analysis[i] = {
          fen,
          score,
          mate,
          white: true,
          best: bm ? bm.san : "—",
          uci: r.best || null,
        };
        if (i > 0) {
          const prev = v.analysis[i - 1],
            move = v.moves[i - 1],
            before = variationPosition(v, i - 1);
          const mover = move.color === "w" ? 1 : -1;
          const beforeScore =
            prev.mate !== null && prev.mate !== undefined ? (prev.mate > 0 ? 10 : -10) : prev.score;
          const afterScore = mate !== null ? (mate > 0 ? 10 : -10) : score;
          let loss =
            beforeScore === null || afterScore === null
              ? 0
              : Math.max(0, Math.min(10, (beforeScore - afterScore) * mover));
          const same = !!(
            prev.uci &&
            prev.uci.slice(0, 4) === move.from + move.to &&
            (prev.uci.length < 5 || prev.uci[4] === (move.promotion || ""))
          );
          const after = variationPosition(v, i),
            reply = v.moves[i],
            replyPosition = i < v.moves.length ? variationPosition(v, i + 1) : null;
          const matingDeflection =
            isPieceSacrifice(before, variationPosition(v, i), move) &&
            isMatingDeflection(before, move, reply, mate);
          const stalemateSacrifice = isStalemateSacrifice(after, { ...move, color: before.turn() });
          const sacrificed =
            isPieceSacrifice(
              before,
              after,
              { ...move, from: move.from, to: move.to },
              reply,
              replyPosition
            ) ||
            matingDeflection ||
            stalemateSacrifice;
          const grade = classify(
            loss,
            { ...move, color: before.turn() },
            i - 1,
            beforeScore,
            afterScore,
            sacrificed,
            same,
            before.moves().length,
            matingDeflection,
            false,
            stalemateSacrifice
          );
          prev.moveGrade = grade;
          prev.loss = loss;
        }
        persistVariations();
        $("variationStatus").textContent =
          "Evaluating " + v.name + " · " + (i + 1) + " / " + total + " positions…";
        renderReview();
      }
      if (token === variationAnalysisToken) {
        for (let i = 0; i < v.moves.length; i++) {
          const prev = v.analysis[i],
            next = v.analysis[i + 1],
            move = v.moves[i],
            before = variationPosition(v, i);
          if (!prev || !next) continue;
          const mover = move.color === "w" ? 1 : -1;
          const beforeScore =
            prev.mate !== null && prev.mate !== undefined ? (prev.mate > 0 ? 10 : -10) : prev.score;
          const afterScore =
            next.mate !== null && next.mate !== undefined ? (next.mate > 0 ? 10 : -10) : next.score;
          const loss =
            beforeScore === null || afterScore === null
              ? 0
              : Math.max(0, Math.min(10, (beforeScore - afterScore) * mover));
          const same = !!(
            prev.uci &&
            prev.uci.slice(0, 4) === move.from + move.to &&
            (prev.uci.length < 5 || prev.uci[4] === (move.promotion || ""))
          );
          const after = variationPosition(v, i + 1),
            reply = v.moves[i + 1],
            replyPosition = i + 1 < v.moves.length ? variationPosition(v, i + 2) : null;
          const matingDeflection =
            isPieceSacrifice(before, variationPosition(v, i + 1), move) &&
            isMatingDeflection(before, move, reply, next.mate);
          const stalemateSacrifice = isStalemateSacrifice(after, { ...move, color: before.turn() });
          const sacrificed =
            isPieceSacrifice(
              before,
              after,
              { ...move, from: move.from, to: move.to },
              reply,
              replyPosition
            ) ||
            matingDeflection ||
            stalemateSacrifice;
          next.moveGrade = classify(
            loss,
            { ...move, color: before.turn() },
            i,
            beforeScore,
            afterScore,
            sacrificed,
            same,
            before.moves().length,
            matingDeflection,
            false,
            stalemateSacrifice
          );
          next.loss = loss;
        }
        persistVariations();
        $("variationStatus").textContent =
          v.name + " · Complete · " + total + " positions evaluated at depth " + depth + ".";
        renderReview();
      }
    } catch (e) {
      if (token === variationAnalysisToken)
        $("variationStatus").textContent = "Branch evaluation failed: " + e.message;
    }
  }
  function evaluationBarPercent(whiteScore, whiteMate = null, result = null) {
    if (whiteMate !== null && whiteMate !== undefined) {
      if (whiteMate > 0) return 100;
      if (whiteMate < 0) return 0;
      return result === "1-0" ? 100 : result === "0-1" ? 0 : 50;
    }
    if (whiteScore === null || !Number.isFinite(whiteScore)) return 50;

    // Stockfish scores are in pawns from White's perspective. A smooth curve
    // keeps small advantages visible without making modest evaluations look
    // like completely winning positions.
    const score = Math.max(-30, Math.min(30, whiteScore));
    return Math.max(0, Math.min(100, 50 + 50 * (2 / (1 + Math.exp(-0.42 * score)) - 1)));
  }
  function setEvalBarHeight(value) {
    const fill = $("evalFill");
    if (!fill) return;
    requestAnimationFrame(() => {
      fill.style.height = (typeof value === "number" ? value : parseFloat(value)) + "%";
    });
  }
  function syncEvalBarHeight() {
    const board = $("reviewBoard"),
      area = board && board.closest(".review-board-area"),
      column = area && area.querySelector(".eval-column");
    if (board && column && area) {
      const boardRect = board.getBoundingClientRect(),
        areaRect = area.getBoundingClientRect();
      if (boardRect.height > 0) {
        column.style.height = boardRect.height + "px";
        column.style.marginTop = Math.max(0, boardRect.top - areaRect.top) + "px";
      }
    }
  }
  window.addEventListener("resize", syncEvalBarHeight);
  function renderReview() {
    const branch = getVariation(activeVariationId),
      g = branch ? variationPosition(branch, variationPly) : replayAt(reviewPly),
      moves = branch ? branch.moves : reviewMoves,
      ply = branch ? variationPly : reviewPly,
      current = branch ? null : reviewResults[reviewPly - 1];
    const openingBox = $("reviewOpening");
    if (openingBox) {
      const oi = identifyOpening(
        moves.slice(0, ply),
        branch ? branch.startFen || reviewGame.startFen : reviewGame && reviewGame.startFen
      );
      openingBox.innerHTML = "";
      const ot = document.createElement("strong"),
        os = document.createElement("div");
      os.className = "tiny";
      ot.textContent = oi ? oi.name : "Opening not identified";
      os.textContent = oi
        ? (oi.eco ? oi.eco + " · " : "") + oi.matched + " book plies matched"
        : "This game has not entered a recognized built-in opening line.";
      openingBox.append(ot, os);
    }
    const tagInfo = {
      Brilliant: { type: "brilliant", asset: "/brilliant.svg", label: "Brilliant Move" },
      Great: { type: "great", asset: "/great.svg", label: "Great Move" },
      Best: { type: "best", asset: "/best.svg?v=20261228-2", label: "Best Move" },
      Good: { type: "good", asset: "/good.svg?v=20261228-2", label: "Good Move" },
      Forced: { type: "forced", asset: "/forced.svg", label: "Forced Move" },
      Blunder: { type: "blunder", asset: "/blunder.svg", label: "Blunder" },
      Inaccuracy: { type: "inaccuracy", asset: "/inaccuracy.svg", label: "Inaccuracy" },
      Miss: { type: "miss", asset: "/miss.svg?v=20261228-2", label: "Missed winning chance" },
      Mistake: { type: "mistake", asset: "/mistake.svg", label: "Mistake" },
      Book: { type: "book", asset: "/book.svg?v=20261228-2", label: "Book Move" },
      Extraordinary: {
        type: "extraordinary",
        asset: "/special_extraordinary.svg",
        label: "Extraordinary",
      },
      Horrible: { type: "horrible", asset: "/special_horrible.svg", label: "Horrible" },
      Amazing: { type: "amazing", asset: "/special_amazing.svg", label: "Amazing" },
      Disastrous: { type: "disastrous", asset: "/special_disastrous.svg", label: "Disastrous" },
    };
    const branchMoveRating = branch && ply > 0 && branch.analysis && branch.analysis[ply];
    const branchMove = branch && ply > 0 ? branch.moves[ply - 1] : null;
    const manualTagName = !branch && ply > 0 ? manualMoveFlairs[ply - 1] : "";
    const tag = branch
      ? branchMoveRating && tagInfo[branchMoveRating.moveGrade]
        ? { ...tagInfo[branchMoveRating.moveGrade], square: branchMove.to, from: branchMove.from }
        : null
      : manualTagName && tagInfo[manualTagName]
        ? {
            ...tagInfo[manualTagName],
            square: reviewMoves[ply - 1].to,
            from: reviewMoves[ply - 1].from,
          }
        : current && tagInfo[current.grade]
          ? {
              ...tagInfo[current.grade],
              square: reviewMoves[ply - 1].to,
              from: reviewMoves[ply - 1].from,
            }
          : null;
    renderBoard($("reviewBoard"), g, !!branch && !g.game_over(), getLast(g), tag);
    syncEvalBarHeight();
    renderReviewMaterial(g);
    $("reviewCounter").textContent = branch
      ? branch.name + " · " + ply + " / " + moves.length
      : ply + " / " + moves.length;
    const hasRecordedClocks = !branch && (reviewMoves || []).some((m) => m.clock != null);
    $("reviewClockHistory").classList.toggle("hidden", !hasRecordedClocks);
    if (hasRecordedClocks) {
      const clocks = recordedClocksAt(reviewPly, reviewMoves);
      $("reviewWhiteClock").textContent = formatRecordedClock(clocks.w);
      $("reviewBlackClock").textContent = formatRecordedClock(clocks.b);
    }
    if (branch) {
      const ev = branch.analysis && branch.analysis[ply];
      if (ev) {
        const whiteScore = ev.score ?? 0,
          branchMateResult = ev.mate === 0 ? (g.turn() === "w" ? "0-1" : "1-0") : null;
        setEvalBarHeight(evaluationBarPercent(whiteScore, ev.mate, branchMateResult));
        $("evalScore").textContent =
          ev.mate !== null && ev.mate !== undefined
            ? branchMateResult || "M" + Math.abs(ev.mate)
            : (whiteScore > 0 ? "+" : "") + whiteScore.toFixed(1);
        $("engineLine").textContent =
          "Variation position · " +
          (ev.mate !== null && ev.mate !== undefined
            ? branchMateResult || "Mate " + ev.mate
            : (whiteScore > 0 ? "+" : "") + whiteScore.toFixed(2)) +
          " · Best: " +
          (ev.best || "—");
      } else {
        setEvalBarHeight("50%");
        $("evalScore").textContent = "…";
        $("engineLine").textContent = "Variation mode · " + positionStatus(g);
      }
    } else if (current && current.post !== null) {
      const whiteEval = current.post,
        mate = current.postMate;
      currentEval = whiteEval;
      if (mate !== null && mate !== undefined) {
        setEvalBarHeight(evaluationBarPercent(whiteEval, mate, current.postResult));
        $("evalScore").textContent =
          mate === 0 ? current.postResult || "1-0" : "M" + Math.abs(mate);
        $("engineLine").textContent =
          "Position: " +
          (mate === 0 ? current.postResult || "1-0" : "M" + Math.abs(mate)) +
          " · " +
          current.grade +
          " · Best: " +
          (current.best || "—");
      } else {
        setEvalBarHeight(evaluationBarPercent(whiteEval));
        $("evalScore").textContent = (whiteEval > 0 ? "+" : "") + whiteEval.toFixed(1);
        $("engineLine").textContent =
          "Position: " +
          (whiteEval > 0 ? "+" : "") +
          whiteEval.toFixed(2) +
          " · " +
          current.grade +
          " · Best: " +
          (current.best || "—");
      }
    } else {
      setEvalBarHeight("50%");
      $("evalScore").textContent = "0.0";
    }
    $("reviewStart").disabled = ply === 0;
    $("reviewPrev").disabled = ply === 0;
    $("reviewNext").disabled = ply >= moves.length;
    $("reviewEnd").disabled = ply >= moves.length;
    renderVariationPicker();
    const box = $("analysisRows");
    box.innerHTML = "";
    const fragment = document.createDocumentFragment();
    moves.forEach((m, i) => {
      const row = document.createElement("div");
      row.className = "analysis-row" + (ply === i + 1 ? " active" : "");
      const n = document.createElement("span");
      n.textContent = Math.floor(i / 2) + 1 + (i % 2 ? "…" : ".");
      const move = document.createElement("button");
      move.textContent = m.san;
      if (!branch && m.clock != null) {
        const clock = document.createElement("span");
        clock.className = "move-clock";
        clock.textContent = formatRecordedClock(m.clock);
        move.appendChild(clock);
      }
      move.onclick = () => {
        if (branch) variationPly = i + 1;
        else reviewPly = i + 1;
        selected = null;
        renderReview();
      };
      const grade = document.createElement("em");
      const result = branch ? null : reviewResults[i];
      const branchEval = branch && branch.analysis && branch.analysis[i + 1];
      grade.textContent = result
        ? result.grade +
          " · " +
          (result.postMate !== null && result.postMate !== undefined
            ? "M" + Math.abs(result.postMate)
            : result.post === null || result.post === undefined
              ? "—"
              : (result.post > 0 ? "+" : "") + result.post.toFixed(2))
        : branchEval
          ? branchEval.moveGrade
            ? branchEval.moveGrade +
              " · " +
              (branchEval.mate !== null && branchEval.mate !== undefined
                ? "M" + Math.abs(branchEval.mate)
                : (branchEval.score > 0 ? "+" : "") + branchEval.score.toFixed(2))
            : branchEval.mate !== null && branchEval.mate !== undefined
              ? "M" + Math.abs(branchEval.mate)
              : (branchEval.score > 0 ? "+" : "") +
                branchEval.score.toFixed(2) +
                " · " +
                branchEval.best
          : branch
            ? "Evaluating…"
            : "Pending";
      if (!branch && result && result.grade === "Brilliant") {
        row.classList.add("brilliant-explore");
        row.title =
          "Right-click to explore a variation and understand why this move was brilliant.";
        row.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          exploreBrilliantVariation(i, result);
        });
      }
      const manualOptions = {
        Brilliant: ["Brilliant", "/brilliant.svg"],
        Great: ["Great", "/great.svg"],
        Best: ["Best", "/best.svg?v=20261228-2"],
        Forced: ["Forced", "/forced.svg"],
        Good: ["Good", "/good.svg?v=20261228-2"],
        Book: ["Book", "/book.svg?v=20261228-2"],
        Inaccuracy: ["Inaccuracy", "/inaccuracy.svg"],
        Miss: ["Miss", "/miss.svg?v=20261228-2"],
        Mistake: ["Mistake", "/mistake.svg"],
        Blunder: ["Blunder", "/blunder.svg"],
        Extraordinary: ["Extraordinary", "/special_extraordinary.svg"],
        Horrible: ["Horrible", "/special_horrible.svg"],
        Amazing: ["Amazing", "/special_amazing.svg"],
        Disastrous: ["Disastrous", "/special_disastrous.svg"],
      };
      const manualValue = branch ? "" : manualMoveFlairs[i] || "";
      if (manualValue && manualOptions[manualValue]) {
        grade.textContent = manualValue;
        grade.className = "manual-move-grade manual-" + manualValue.toLowerCase();
        grade.title = manualValue + " (your annotation)";
        grade.setAttribute("aria-label", manualValue + " (your annotation)");
      } else if (result && tagInfo[result.grade]) {
        const icon = document.createElement("img");
        icon.className = "analysis-grade-icon";
        icon.src = tagInfo[result.grade].asset;
        icon.alt = tagInfo[result.grade].label;
        icon.title = tagInfo[result.grade].label;
        grade.appendChild(icon);
      }
      row.append(n, move, grade);
      const manualWrap = document.createElement("div");
      manualWrap.className = "manual-flair-control";
      const manualSelect = document.createElement("select");
      manualSelect.className = "manual-flair-select";
      manualSelect.setAttribute("aria-label", "Your classification for " + m.san);
      const emptyOption = document.createElement("option");
      emptyOption.value = "";
      emptyOption.textContent = "Add flair…";
      manualSelect.appendChild(emptyOption);
      const actualGroup = document.createElement("optgroup");
      actualGroup.label = "Classifications";
      const specialGroup = document.createElement("optgroup");
      specialGroup.label = "Special Move Classifications";
      Object.keys(manualOptions).forEach((name) => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        (["Extraordinary", "Horrible", "Amazing", "Disastrous"].includes(name)
          ? specialGroup
          : actualGroup
        ).appendChild(option);
      });
      manualSelect.append(actualGroup, specialGroup);
      manualSelect.value = manualValue;
      manualSelect.disabled = !!branch;
      manualSelect.addEventListener("change", () => {
        if (manualSelect.value) manualMoveFlairs[i] = manualSelect.value;
        else delete manualMoveFlairs[i];
        renderReview();
      });
      manualWrap.appendChild(manualSelect);
      row.appendChild(manualWrap);
      const note = document.createElement("textarea");
      note.className = "move-note";
      note.placeholder = "Add a note for this move…";
      note.value = m.note || "";
      note.setAttribute("aria-label", "Note for " + m.san);
      note.disabled = !canEditGameNotes();
      note.addEventListener("change", () => saveMoveNote(!!branch, i, note.value));
      row.appendChild(note);
      fragment.appendChild(row);
    });
    box.appendChild(fragment);
  }
  function clearAnalysisUI() {
    $("analysisStatus").textContent = "Preparing Stockfish…";
    $("analysisProgress").style.width = "0%";
    $("engineLine").textContent = "Loading engine";
    $("gradeCounts").innerHTML = [
      "Brilliant",
      "Great",
      "Best",
      "Forced",
      "Good",
      "Book",
      "Inaccuracy",
      "Miss",
      "Mistake",
      "Blunder",
    ]
      .map((x) => '<div class="grade">' + x + " <b>0</b></div>")
      .join("");
    reviewResults = [];
    renderReview();
  }
  function updateEvaluationGraph(results) {
    const vals = (results || [])
      .map((x, i) => ({ i, v: Number.isFinite(x.post) ? Math.max(-5, Math.min(5, x.post)) : null }))
      .filter((x) => x.v !== null);
    if (vals.length) {
      const total = Math.max(1, reviewMoves.length - 1),
        pts = vals
          .map((x) => ((x.i / total) * 600).toFixed(1) + "," + (50 - x.v * 9).toFixed(1))
          .join(" ");
      $("reviewGraphLine").setAttribute("points", pts);
      const first = pts.split(" ")[0],
        last = pts.split(" ").at(-1);
      $("reviewGraphArea").setAttribute(
        "d",
        "M " +
          first +
          " L " +
          pts.replace(/ /g, " L ") +
          " L " +
          last.split(",")[0] +
          ",50 L " +
          first.split(",")[0] +
          ",50 Z"
      );
    } else {
      $("reviewGraphLine").setAttribute("points", "");
      $("reviewGraphArea").setAttribute("d", "");
    }
  }
  function showAnalysis(data) {
    const moves = Array.isArray(data.moves) ? data.moves : [];
    let cleaned = false;
    moves.forEach((move) => {
      if (!move || typeof move !== "object" || typeof move.grade !== "string") return;
      const normalized = normalizeMoveGrade(move.grade);
      if (normalized !== move.grade) {
        move.grade = normalized;
        cleaned = true;
      }
    });
    if (cleaned && reviewGame) {
      reviewGame.analysis = data;
      const saved = getSaved();
      const index = saved.findIndex((game) => game.id === reviewGame.id);
      if (index >= 0) {
        saved[index].analysis = data;
        setSaved(saved);
      }
      if (reviewGame.publicId && reviewGame.ownerToken)
        syncPublishedGame(reviewGame).catch((error) =>
          console.warn("Could not sync cleaned analysis:", error)
        );
    }
    reviewResults = moves;
    const initialTurn =
        reviewGame && reviewGame.startFen ? new Chess(reviewGame.startFen).turn() : "w",
      moveColor = (x, i) =>
        x.color || (i % 2 === 0 ? initialTurn : initialTurn === "w" ? "b" : "w");
    const grades = [
        "Brilliant",
        "Great",
        "Best",
        "Forced",
        "Good",
        "Book",
        "Inaccuracy",
        "Mistake",
        "Miss",
        "Blunder",
      ],
      counts = { w: {}, b: {} },
      losses = { w: [], b: [] };
    reviewResults.forEach((x, i) => {
      const color = moveColor(x, i);
      counts[color][x.grade] = (counts[color][x.grade] || 0) + 1;
      if (Number.isFinite(x.loss)) losses[color].push(x.loss);
    });
    $("gradeCounts").innerHTML = grades
      .map(
        (x) =>
          '<div class="grade">' +
          x +
          " <b>" +
          ((counts.w[x] || 0) + (counts.b[x] || 0)) +
          "</b></div>"
      )
      .join("");
    $("reviewBreakdown").innerHTML = grades
      .map(
        (x) =>
          '<div class="grade">' +
          x +
          " <b>" +
          (counts.w[x] || 0) +
          " · " +
          (counts.b[x] || 0) +
          "</b></div>"
      )
      .join("");
    const avg = (c) =>
        losses[c].length ? losses[c].reduce((a, b) => a + b, 0) / losses[c].length : null,
      accuracy = (c) => {
        const weights = {
          Brilliant: 135,
          Great: 115,
          Best: 100,
          Forced: 100,
          Good: 92,
          Inaccuracy: 75,
          Mistake: 48,
          Miss: 30,
          Blunder: 0,
          Book: 100,
        };
        let total = 0,
          weight = 0;
        reviewResults.forEach((m, i) => {
          if (moveColor(m, i) !== c) return;
          const gradeScore = weights[m.grade] ?? 85;
          const complexity = Math.max(
            0.75,
            Math.min(1.35, 0.75 + Math.max(1, m.legalMoves || 20) * 0.02)
          );
          const moveWeight = m.grade === "Forced" ? 0.45 : complexity;
          const lossPenalty = Math.min(18, Math.max(0, (m.loss || 0) - 0.25) * 1.5);
          const score = Math.max(0, gradeScore - lossPenalty);
          total += score * moveWeight;
          weight += moveWeight;
        });
        return weight ? Math.max(0, Math.min(100, total / weight)).toFixed(1) : "—";
      };
    $("whiteAccuracy").textContent = accuracy("w");
    $("blackAccuracy").textContent = accuracy("b");
    $("whiteAcpl").textContent = avg("w") === null ? "—" : avg("w").toFixed(2);
    $("blackAcpl").textContent = avg("b") === null ? "—" : avg("b").toFixed(2);
    $("reviewMovesCount").textContent = reviewResults.length;
    $("reviewErrors").textContent = ["Mistake", "Blunder", "Miss"].reduce(
      (n, g) => n + (counts.w[g] || 0) + (counts.b[g] || 0),
      0
    );
    $("analysisStatus").textContent =
      "Analysis complete · " + reviewResults.length + " moves classified";
    $("engineLine").textContent =
      "Average centipawn loss: " +
      (data.acpl === null ? "—" : data.acpl.toFixed(1)) +
      " · Engine depth " +
      data.depth;
    renderReview();
    const graphResults = reviewResults;
    requestAnimationFrame(() => {
      if (reviewGame && reviewResults === graphResults) updateEvaluationGraph(graphResults);
    });
  }
  function renderReviewMaterial(g) {
    const initial = new Chess(reviewGame && reviewGame.startFen ? reviewGame.startFen : undefined),
      base = { w: {}, b: {} },
      now = { w: {}, b: {} },
      values = { p: 1, n: 3, b: 3, r: 5, q: 9 },
      asset = { p: "P", n: "N", b: "B", r: "R", q: "Q" };
    [initial.board(), g.board()].forEach((board, index) =>
      board.forEach((row) =>
        row.forEach((p) => {
          if (!p) return;
          const counts = index === 0 ? base : now;
          counts[p.color][p.type] = (counts[p.color][p.type] || 0) + 1;
        })
      )
    );
    for (const color of ["w", "b"]) {
      const box = $(color === "w" ? "reviewWhiteMaterial" : "reviewBlackMaterial");
      box.innerHTML = "";
      let lost = [];
      for (const type of ["q", "r", "b", "n", "p"]) {
        const count = Math.max(
          0,
          (base[color === "w" ? "b" : "w"][type] || 0) - (now[color === "w" ? "b" : "w"][type] || 0)
        );
        for (let i = 0; i < count; i++) lost.push(type);
      }
      lost.forEach((type) => {
        const img = document.createElement("img");
        img.src = pieceAsset(color === "w" ? "b" : "w", asset[type]);
        img.alt = "Captured " + type;
        img.title = "Captured " + type;
        box.appendChild(img);
      });
      const lead = materialBalance(g, color);
      if (lead > 0) {
        const amount = document.createElement("span");
        amount.className = "material-score";
        amount.textContent = "+" + lead;
        box.appendChild(amount);
      }
    }
  }
  function materialValue(g, color) {
    const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let total = 0;
    g.board().forEach((row) =>
      row.forEach((p) => {
        if (p && p.color === color) total += values[p.type];
      })
    );
    return total;
  }
  function materialBalance(g, color) {
    return materialValue(g, color) - materialValue(g, color === "w" ? "b" : "w");
  }
  function isPieceSacrifice(before, after, move) {
    const piece = before.get(move.from);
    if (!piece || piece.type === "p" || piece.type === "k") return false;
    const mover = piece.color,
      baseline = materialBalance(before, mover),
      captures = after.moves({ verbose: true }).filter((m) => m.to === move.to && m.captured);
    for (const capture of captures) {
      const accepted = new Chess(after.fen());
      if (
        !accepted.move({
          from: capture.from,
          to: capture.to,
          promotion: capture.promotion || "q",
        }) ||
        accepted.in_checkmate()
      )
        continue;
      const recaptures = accepted
        .moves({ verbose: true })
        .filter((reply) => reply.color === mover && reply.to === capture.to && reply.captured);
      if (recaptures.length) {
        let bestBalance = -Infinity;
        for (const recapture of recaptures) {
          const continuation = new Chess(accepted.fen());
          if (
            continuation.move({
              from: recapture.from,
              to: recapture.to,
              promotion: recapture.promotion || "q",
            })
          )
            bestBalance = Math.max(bestBalance, materialBalance(continuation, mover));
        }
        if (bestBalance < baseline - 0.5) return true;
        continue;
      }
      if (materialBalance(accepted, mover) - baseline < -0.5) return true;
    }
    return false;
  }
  async function hasMissedSafeMajorCapture(before, move, depth) {
    const capturer = move.color,
      baseline = materialBalance(before, capturer);
    for (const capture of before.moves({ verbose: true })) {
      if (capture.color !== capturer || !capture.captured || !["r", "q"].includes(capture.captured))
        continue;
      if (capture.from === move.from && capture.to === move.to) continue;
      const test = new Chess(before.fen());
      if (!test.move({ from: capture.from, to: capture.to, promotion: capture.promotion || "q" }))
        continue;
      if (test.in_stalemate() || test.in_checkmate()) continue;
      const immediateRecapture = test
        .moves({ verbose: true })
        .some((reply) => reply.color !== capturer && reply.to === capture.to && reply.captured);
      if (!immediateRecapture && materialBalance(test, capturer) - baseline >= 1.5) return true;
      /* Material alone is not enough when the capturing piece can be won by a later tactic, so verify borderline cases with local Stockfish. */ const result =
        await localPostGameSearch(test.fen(), depth, 1);
      const score = scoreFromInfo(result.info, test.turn());
      if (score === null) continue;
      const winningScore = score * (test.turn() === capturer ? 1 : -1);
      if (winningScore >= 1.5) return true;
    }
    return false;
  }
  async function isForcedMateAfterAcceptance(after, move, depth) {
    const piece = after.get(move.to);
    if (!piece || piece.type === "p" || piece.type === "k") return false;
    const mover = piece.color,
      enemy = mover === "w" ? "b" : "w",
      captures = after
        .moves({ verbose: true })
        .filter((capture) => capture.color === enemy && capture.to === move.to && capture.captured);
    if (!captures.length) return false;
    for (const capture of captures) {
      const accepted = new Chess(after.fen());
      if (
        !accepted.move({ from: capture.from, to: capture.to, promotion: capture.promotion || "q" })
      )
        return false;
      if (accepted.in_checkmate() || accepted.in_stalemate()) return false;
      const result = await analyzePosition(accepted.fen(), Math.max(16, depth), 1),
        mate = mateFromResult(result, accepted.turn());
      if (mate === null || mate * (mover === "w" ? 1 : -1) <= 0) return false;
    }
    return true;
  }
  function isUnansweredCaptureOffer(before, after, move) {
    const piece = before.get(move.from);
    if (!piece || piece.type === "p" || piece.type === "k") return false;
    const mover = piece.color,
      baseline = materialBalance(before, mover),
      enemy = mover === "w" ? "b" : "w";
    for (const capture of after.moves({ verbose: true })) {
      if (capture.color !== enemy || capture.to !== move.to || !capture.captured) continue;
      const test = new Chess(after.fen());
      if (!test.move({ from: capture.from, to: capture.to, promotion: capture.promotion || "q" }))
        continue;
      if (test.in_stalemate()) continue;
      const recaptures = test
        .moves({ verbose: true })
        .filter((reply) => reply.color === mover && reply.to === move.to && reply.captured);
      if (!recaptures.length) {
        if (materialBalance(test, mover) < baseline - 0.5) return true;
        continue;
      }
      let bestAfterRecapture = -Infinity;
      for (const recapture of recaptures) {
        const continuation = new Chess(test.fen());
        if (
          continuation.move({
            from: recapture.from,
            to: recapture.to,
            promotion: recapture.promotion || "q",
          })
        )
          bestAfterRecapture = Math.max(bestAfterRecapture, materialBalance(continuation, mover));
      }
      if (bestAfterRecapture < baseline - 0.5) return true;
    }
    return false;
  }
  function isMatingDeflection(before, move, replyMove, postMate) {
    const piece = before.get(move.from);
    if (
      !piece ||
      piece.type === "p" ||
      piece.type === "k" ||
      !replyMove ||
      replyMove.to !== move.to ||
      replyMove.captured !== piece.type ||
      postMate === null ||
      postMate === undefined
    )
      return false;
    const mover = piece.color === "w" ? 1 : -1;
    return postMate * mover > 0 && Math.abs(postMate) <= 5;
  }
  function isStalemateSacrifice(after, move) {
    const offered = after.get(move.to);
    if (!offered || offered.type === "k") return false;
    const enemy = offered.color === "w" ? "b" : "w";
    let hasCapture = false;
    for (const reply of after.moves({ verbose: true })) {
      if (reply.color !== enemy || reply.to !== move.to || !reply.captured) continue;
      const test = new Chess(after.fen());
      const captured = test.move({
        from: reply.from,
        to: reply.to,
        promotion: reply.promotion || "q",
      });
      if (!captured) continue;
      hasCapture = true; // The offer is only a stalemate trap if every legal capture of the offered piece leaves the capturer stalemated. A winning knight capture must invalidate the Brilliant classification.
      if (!test.in_stalemate()) return false;
    }
    return hasCapture;
  }
  function onlySavingMove(infos, depth, playedUci, legalCount, bestScore, loss, rootColor) {
    if (legalCount <= 1 || legalCount > 8 || loss > 0.25 || bestScore === null || bestScore < -0.2)
      return false;
    const latest = new Map();
    for (const line of infos || []) {
      if (!line.startsWith("info ")) continue;
      const d = line.match(/\bdepth (\d+)/),
        mp = line.match(/\bmultipv (\d+)/),
        score = line.match(/\bscore (cp|mate) (-?\d+)/),
        pv = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);
      if (!d || !mp || !score || !pv || Number(d[1]) !== depth) continue;
      const rank = Number(mp[1]);
      let value = score[1] === "cp" ? Number(score[2]) / 100 : Number(score[2]) > 0 ? 100 : -100;
      if (rootColor === "b") value = -value;
      latest.set(rank, { uci: pv[1], value });
    }
    if (latest.size !== legalCount) return false;
    const target = bestScore >= 1.5 ? 1.5 : -0.2;
    const preserving = [...latest.values()].filter((x) => x.value >= target);
    return preserving.length === 1 && preserving[0].uci === playedUci;
  }
  function classify(
    loss,
    move,
    ply,
    preScore,
    postScore,
    sacrifice,
    same,
    legalCount,
    mateCombination,
    greatMove,
    stalemateSacrifice = false,
    tacticalAcceptance = false
  ) {
    const mover = move.color === "w" ? 1 : -1;
    const after = postScore === null ? null : postScore * mover;
    const tacticalMate = !!mateCombination && loss <= 0.5;
    // Any real sacrifice counts unless it loses enough to be a Blunder.
    const soundSacrifice = sacrifice && loss <= 1.5;
    if (stalemateSacrifice || tacticalAcceptance) return "Brilliant";
    if (soundSacrifice || (sacrifice && tacticalMate)) return "Brilliant";
    if (legalCount === 1) return "Forced";
    if (greatMove && !sacrifice) return "Great";
    if (same) return "Best";
    if (loss <= 0.25) return "Good";
    if (loss <= 0.65) return "Inaccuracy";
    if (loss <= 1.5) return "Mistake";
    return "Blunder";
  }
  async function analyzePosition(fen, depth, multi = 1) {
    return (
      mateInOneAnalysisResult(fen, depth) ||
      terminalAnalysisResult(fen, depth) ||
      postGameSearch(fen, depth, multi)
    );
  }
  function mateInOneAnalysisResult(fen, depth) {
    const position = new Chess(fen),
      moves = position.moves({ verbose: true }),
      mates = [];
    for (const move of moves) {
      const test = new Chess(fen);
      const played = test.move({ from: move.from, to: move.to, promotion: move.promotion || "q" });
      if (played && test.in_checkmate()) mates.push(move.from + move.to + (move.promotion || ""));
    }
    if (!mates.length) return null;
    const infos = mates.map(
      (uci, i) => "info depth " + depth + " multipv " + (i + 1) + " score mate 1 pv " + uci
    );
    return {
      best: mates[0],
      info: infos[0],
      infos,
      source: "Immediate mate detection",
      scorePerspective: "side-to-move",
    };
  }
  function terminalAnalysisResult(fen, depth) {
    const position = new Chess(fen);
    if (position.in_checkmate())
      return {
        best: "(none)",
        info: "info depth " + depth + " score mate 0",
        infos: [],
        source: "Terminal position",
      };
    if (position.in_stalemate() || position.insufficient_material())
      return {
        best: "(none)",
        info: "info depth " + depth + " score cp 0",
        infos: [],
        source: "Terminal position",
      };
    return null;
  }
  async function runAnalysis() {
    if (!reviewGame) return;
    cloudAnalysisStopped = false;
    const token = ++analysisToken;
    analysisRunning = true;
    analysisEngineMode = "lichess";
    $("analysisStatus").textContent = "Checking Lichess Cloud Eval…";
    $("reanalyze").disabled = true;
    try {
      const depth = 16,
        depthLabel = "DEPTH 16",
        results = [],
        losses = [],
        finalPosition = replayAt(reviewMoves.length),
        mateWinner = finalPosition.in_checkmate()
          ? finalPosition.turn() === "w"
            ? "b"
            : "w"
          : null;
      const analysisPositions = [
          ...new Set(
            Array.from({ length: reviewMoves.length }, (_, i) => [
              replayAt(i).fen(),
              replayAt(i + 1).fen(),
            ]).flat()
          ),
        ],
        positionResults = new Map();
      let nextPosition = 0,
        localQueue = [],
        localQueuePromise = Promise.resolve(),
        localQueueError = null;
      const drainLocalQueue = () => {
        localQueuePromise = localQueuePromise.then(async () => {
          while (localQueue.length && token === analysisToken && !cloudAnalysisStopped) {
            const fen = localQueue.shift();
            if (positionResults.has(fen)) continue;
            try {
              const result = await localPostGameSearch(fen, depth, 1);
              if (token !== analysisToken || cloudAnalysisStopped) break;
              if (!positionResults.has(fen)) positionResults.set(fen, result);
            } catch (error) {
              localQueueError = error;
              break;
            }
          }
        });
        return localQueuePromise;
      };
      const lookupWorkers = Array.from(
        { length: Math.min(4, analysisPositions.length) },
        async () => {
          while (true) {
            if (token !== analysisToken || cloudAnalysisStopped) return;
            const index = nextPosition++;
            if (index >= analysisPositions.length) return;
            const fen = analysisPositions[index],
              tactical = mateInOneAnalysisResult(fen, depth),
              terminal = tactical || terminalAnalysisResult(fen, depth);
            if (terminal) {
              positionResults.set(fen, terminal);
              continue;
            }
            const controller = new AbortController();
            cloudAnalysisControllers.add(controller);
            const timeout = setTimeout(() => controller.abort(), 12000);
            try {
              if (Date.now() < lichessCooldownUntil)
                throw new Error("Lichess rate-limit cooldown is active.");
              const cached = await requestLichessCloudEval(fen, 1, controller.signal);
              const result = cloudEvalToSearch(cached, fen, depth);
              if (token === analysisToken && !cloudAnalysisStopped)
                positionResults.set(fen, result);
            } catch (error) {
              if (token !== analysisToken || cloudAnalysisStopped) return;
              if (error && String(error.message || error).includes("rate-limit"))
                lichessCooldownUntil = Math.max(lichessCooldownUntil, Date.now() + 60000);
              localQueue.push(fen);
              drainLocalQueue();
            } finally {
              clearTimeout(timeout);
              cloudAnalysisControllers.delete(controller);
            }
          }
        }
      );
      $("analysisStatus").textContent =
        "Fetching Lichess Cloud Eval while local Stockfish fills uncached positions…";
      await Promise.all(lookupWorkers);
      if (localQueue.length) drainLocalQueue();
      await localQueuePromise;
      if (localQueueError)
        throw new Error("Local Stockfish failed: " + (localQueueError.message || localQueueError));
      if (token !== analysisToken) return;
      let previousResult = null;
      for (let i = 0; i < reviewMoves.length; i++) {
        if (token !== analysisToken) return;
        const move = reviewMoves[i],
          before = replayAt(i),
          after = replayAt(i + 1);
        let pre = 0,
          post = 0,
          preMate = null,
          postMate = null,
          best = null,
          bestUci = null,
          grade = "Good",
          loss = 0;
        try {
          const preR = previousResult || positionResults.get(before.fen());
          bestUci = preR.best;
          const bestPosition = new Chess(before.fen());
          const bestMove =
            bestUci && bestUci !== "(none)"
              ? bestPosition.move({
                  from: bestUci.slice(0, 2),
                  to: bestUci.slice(2, 4),
                  promotion: bestUci[4] || "q",
                })
              : null;
          best = bestMove ? bestMove.san : bestUci;
          pre = scoreFromResult(preR, before.turn());
          preMate = mateFromResult(preR, before.turn());
          const postR = positionResults.get(after.fen());
          previousResult = postR;
          post = scoreFromResult(postR, after.turn());
          postMate = mateFromResult(postR, after.turn());
          if (pre === null || post === null)
            throw new Error("Stockfish returned no usable evaluation for move " + (i + 1));
          const mover = move.color === "w" ? 1 : -1;
          const wasAlreadyMated = preMate !== null && preMate * mover < 0;
          const allowsMate = postMate !== null && postMate * mover < 0;
          const playedUci = move.from + move.to + (move.promotion || ""),
            same = !!bestUci && bestUci === playedUci;
          // Cap scores so +15 -> "mate" (stored as 10) isn't counted as a loss.
          const cap = (v) => Math.max(-10, Math.min(10, v));
          if (same) {
            loss = 0; // the engine's own best move can't lose evaluation
          } else if (allowsMate && !wasAlreadyMated) {
            loss = 5;
          } else {
            loss = Math.max(0, (cap(pre) - cap(post)) * mover);
          }
          const replyMove = reviewMoves[i + 1];
          const replyPosition = replyMove ? replayAt(i + 2) : null;
          // Nothing counts as a sacrifice unless taking the piece really wins material.
          const offersMaterial = isPieceSacrifice(before, after, move);
          const matingDeflection =
            offersMaterial && isMatingDeflection(before, move, replyMove, postMate);
          const stalemateSacrifice = isStalemateSacrifice(after, move);
          const sacrificed =
            isPieceSacrifice(before, after, move, replyMove, replyPosition) ||
            matingDeflection ||
            stalemateSacrifice;
          const tacticalAcceptance =
            offersMaterial && (await isForcedMateAfterAcceptance(after, move, depth));
          const soundDecisiveSacrifice = sacrificed && (tacticalAcceptance || loss <= 1.5);
          const unansweredCapture =
            !soundDecisiveSacrifice &&
            !tacticalAcceptance &&
            isUnansweredCaptureOffer(before, after, move);
          let greatMove = false;
          const legalCount = before.moves().length;
          const playerEval = pre * mover;
          if (
            legalCount > 1 &&
            legalCount <= 8 &&
            loss <= 0.25 &&
            playerEval >= -0.2 &&
            playerEval < 2.5
          ) {
            const greatR = await analyzePosition(before.fen(), depth, legalCount);
            greatMove = onlySavingMove(
              greatR.infos,
              depth,
              playedUci,
              legalCount,
              playerEval,
              loss,
              move.color
            );
          }
          const bestWinsImmediately = !!(bestMove && bestPosition.in_checkmate());
          const missedForcedMate =
            preMate !== null &&
            preMate * mover > 0 &&
            !(postMate !== null && postMate * mover > 0) &&
            loss >= 0.75;
          const missedWinningCapture = !!(bestMove && bestMove.captured && loss >= 1.0);
          // A "miss" has to actually cost something.
          const costly = !same && loss >= 0.75;
          const missedMajorCapture =
            costly && (await hasMissedSafeMajorCapture(before, move, depth));
          const missedTactic =
            costly &&
            ((bestWinsImmediately && !after.in_checkmate()) ||
              missedForcedMate ||
              missedWinningCapture ||
              missedMajorCapture);
          const baseGrade = classify(
            loss,
            { ...move, color: before.turn() },
            i,
            pre,
            post,
            sacrificed,
            same,
            before.moves().length,
            matingDeflection,
            greatMove,
            stalemateSacrifice,
            tacticalAcceptance
          );
          const isBookMove = openingBookMoveAt(reviewMoves, i, reviewGame && reviewGame.startFen);
          // Walking into mate, or throwing yourself into a lost position,
          // is a Blunder even if something was also missed along the way.
          const hungTheGame =
            !same && ((allowsMate && !wasAlreadyMated) || (loss > 1.5 && post * mover <= -1.5));
          // A move that hangs the game can never be Brilliant or Great.
          const priorityGrade = !hungTheGame && ["Brilliant", "Great"].includes(baseGrade);
          const candidateGrade = hungTheGame
            ? "Blunder"
            : unansweredCapture && !same && loss > 0.65
              ? "Blunder"
              : missedTactic
                ? "Miss"
                : baseGrade;
          grade = isBookMove ? "Book" : priorityGrade ? baseGrade : candidateGrade;
        } catch (e) {
          throw new Error(
            "Analysis failed on move " + (i + 1) + " (" + move.san + "): " + ((e && e.message) || e)
          );
        }
        results.push({
          ply: i + 1,
          color: move.color,
          move: move.san,
          grade,
          loss,
          best,
          pre,
          post,
          postMate,
          legalMoves: before.moves().length,
          postResult: postMate === 0 ? (after.turn() === "w" ? "0-1" : "1-0") : null,
        });
        if (loss > 0) losses.push(loss);
        $("analysisProgress").style.width = Math.round(((i + 1) / reviewMoves.length) * 100) + "%";
        $("analysisStatus").textContent =
          "Analyzing move " + (i + 1) + " of " + reviewMoves.length + " · " + move.san;
        $("engineLine").textContent = "Best move: " + (best || "—") + " · " + depthLabel;
        reviewResults = results;
        renderReview();
        updateEvaluationGraph(results);
      }
      const acpl = losses.length ? losses.reduce((a, b) => a + b, 0) / losses.length : 0,
        data = { depth: depthLabel, moves: results, acpl, completed: new Date().toISOString() };
      if (token === analysisToken) {
        saveAnalysis(reviewGame.id, data);
        showAnalysis(data);
        toast("Game analysis complete.");
      }
    } catch (e) {
      if (token === analysisToken) {
        const message = String((e && e.message) || e || "Unknown analysis error");
        const detail = "Analysis failed: " + message;
        $("analysisStatus").textContent = detail;
        $("engineLine").textContent = detail;
        $("engineLine").title = (e && e.stack ? e.stack + "\n" : "") + message;
        console.error("[Chessite analysis failure]", {
          message,
          stack: e && e.stack,
          reviewGameId: reviewGame && reviewGame.id,
          moveCount: reviewMoves && reviewMoves.length,
          completedPlies: reviewResults && reviewResults.length,
          fen: typeof before !== "undefined" && before && before.fen ? before.fen() : null,
          error: e,
        });
        toast("Analysis failed. See the error in the analysis panel.");
      }
    } finally {
      if (token === analysisToken) {
        analysisRunning = false;
        $("reanalyze").disabled = false;
      }
    }
  }
  function stopAnalysis() {
    analysisToken++;
    analysisRunning = false;
    cloudAnalysisStopped = true;
    for (const controller of cloudAnalysisControllers) {
      try {
        controller.abort();
      } catch (e) {}
    }
    cloudAnalysisControllers.clear();
    cloudAnalysisAbort = null;
    if (engine) {
      try {
        engine.postMessage("stop");
      } catch (e) {}
    }
    if (postGameEngine) {
      try {
        postGameEngine.postMessage("stop");
      } catch (e) {}
    }
    $("analysisStatus").textContent =
      "Analysis stopped. Reopen or press Analyze again to continue.";
    $("reanalyze").disabled = false;
  }
  $("openPlay").onclick = () => {
    $("offlineChoices").classList.add("hidden");
    $("fenSetup").classList.add("hidden");
    $("modeSettings").classList.add("hidden");
    show("modes");
  };
  $("chooseOffline").onclick = () => {
    $("offlineChoices").classList.toggle("hidden");
    $("fenSetup").classList.remove("hidden");
    $("modeSettings").classList.remove("hidden");
  };
  $("choosePuzzles").onclick = startPuzzleMode;
  $("puzzleHint").onclick = usePuzzleHint;
  $("puzzleLeaderboardLink").onclick = () => {
    location.href = "/online.html?leaderboard=puzzle";
  };
  $("nextPuzzle").onclick = startPuzzleMode;
  $("exitPuzzles").onclick = () => {
    savePuzzleSession();
    document.body.classList.remove("puzzle-mode");
    $("puzzlePanel").classList.add("hidden");
    show("home");
  };
  $("openPublished").onclick = () => {
    show("published");
    renderPublishedGames();
  };
  $("openOngoing").onclick = () => {
    show("ongoing");
    renderOngoingGames();
  };
  $("dashboardStartPlay").onclick = () => $("openPlay").click();
  $("dashboardPuzzles").onclick = startPuzzleMode;
  $("dashboardWatch").onclick = () => $("openOngoing").click();
  $("dashboardLibrary").onclick = () => $("openGames").click();
  $("dashboardPublished").onclick = () => $("openPublished").click();
  $("dashboardOngoing").onclick = () => $("openOngoing").click();
  $("dashboardGamesTab").onclick = () => $("openGames").click();
  $("dashboardWatchTab").onclick = () => $("openOngoing").click();
  $("dashboardPlayTab").onclick = () => $("openPlay").click();
  $("refreshOngoing").onclick = renderOngoingGames;
  $("ongoingFilter").onchange = renderOngoingGames;
  $("ongoingSort").onchange = renderOngoingGames;
  $("exitSpectate").onclick = closeSpectate;
  $("refreshPublished").onclick = renderPublishedGames;
  $("publishedFavoritesFilter").onclick = () => {
    publishedFavoritesOnly = !publishedFavoritesOnly;
    $("publishedFavoritesFilter").textContent = publishedFavoritesOnly
      ? "Show all games"
      : "Show favorites";
    renderPublishedGames();
  };
  $("likePublicGame").onclick = () => setPublicReaction("like", !reviewGame?.liked);
  $("favoritePublicGame").onclick = () => setPublicReaction("favorite", !reviewGame?.favorited);
  $("savePublicGame").onclick = savePublishedGameToLibrary;
  $("importFen").onclick = () => {
    $("fenInput").value = $("startFenInput").value;
    $("fenModal").classList.remove("hidden");
    $("fenInput").focus();
  };
  const closeFen = () => $("fenModal").classList.add("hidden");
  $("closeFen").onclick = closeFen;
  $("cancelFen").onclick = closeFen;
  $("confirmFen").onclick = () => {
    const raw = $("fenInput").value.trim();
    try {
      if (!raw) throw new Error("Paste a FEN first.");
      const test = new Chess();
      if (!test.load(raw)) throw new Error("FEN could not be parsed.");
      $("startFenInput").value = raw.replace(/\s+/g, " ").trim();
      closeFen();
      show("modes");
      toast("FEN loaded. Choose a game mode.");
    } catch (e) {
      toast("Could not import FEN: " + e.message);
    }
  };
  const fenBuilderGlyph = {
    K: "♔",
    Q: "♕",
    R: "♖",
    B: "♗",
    N: "♘",
    P: "♙",
    k: "♚",
    q: "♛",
    r: "♜",
    b: "♝",
    n: "♞",
    p: "♟",
  };
  let fenBuilderBoard = Array.from({ length: 8 }, () => Array(8).fill("")),
    fenBuilderSelected = "Q",
    fenBuilderDragging = null,
    fenBuilderSelectedSquare = null,
    fenBuilderSuppressClick = false;
  function fenBuilderPieceButton(piece) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fen-builder-piece" + (fenBuilderSelected === piece ? " active" : "");
    b.title = {
      K: "White king",
      Q: "White queen",
      R: "White rook",
      B: "White bishop",
      N: "White knight",
      P: "White pawn",
      k: "Black king",
      q: "Black queen",
      r: "Black rook",
      b: "Black bishop",
      n: "Black knight",
      p: "Black pawn",
    }[piece];
    const img = document.createElement("img");
    img.src = pieceAsset(piece === piece.toUpperCase() ? "w" : "b", piece.toLowerCase());
    img.alt = b.title;
    b.appendChild(img);
    b.onclick = () => {
      fenBuilderSelected = piece;
      fenBuilderSelectedSquare = null;
      renderFenBuilderTray();
      renderFenBuilder();
    };
    return b;
  }
  function renderFenBuilderTray() {
    for (const [id, pieces] of [
      ["fenBuilderWhitePieces", "KQRBNP"],
      ["fenBuilderBlackPieces", "kqrbnp"],
    ]) {
      const root = $(id);
      root.innerHTML = "";
      for (const piece of pieces) root.appendChild(fenBuilderPieceButton(piece));
    }
    $("fenBuilderErase").classList.toggle("active", fenBuilderSelected === "erase");
    $("fenBuilderSelect").classList.toggle("active", fenBuilderSelected === "select");
  }
  function fenBuilderLegalMoves(square) {
    try {
      const fen = buildFenFromEditor(),
        position = new Chess(fen),
        piece = position.get(square);
      if (!piece || piece.color !== position.turn()) return [];
      return position.moves({ square, verbose: true });
    } catch {
      return [];
    }
  }
  function fenBuilderPlace(square, piece = fenBuilderSelected) {
    const file = "abcdefgh".indexOf(square[0]),
      rank = 8 - Number(square[1]);
    if (file < 0 || rank < 0 || rank > 7) return;
    fenBuilderBoard[rank][file] = piece;
    fenBuilderSelectedSquare = null;
    renderFenBuilder();
  }
  function fenBuilderClick(square) {
    if (fenBuilderSuppressClick) {
      fenBuilderSuppressClick = false;
      return;
    }
    const file = "abcdefgh".indexOf(square[0]),
      rank = 8 - Number(square[1]),
      piece = fenBuilderBoard[rank]?.[file] || "";
    if (fenBuilderSelected === "erase") {
      fenBuilderBoard[rank][file] = "";
      fenBuilderSelectedSquare = null;
      renderFenBuilder();
      return;
    }
    if (fenBuilderSelected === "select") {
      if (fenBuilderSelectedSquare) {
        const moves = fenBuilderLegalMoves(fenBuilderSelectedSquare),
          move = moves.find((m) => m.to === square);
        if (move) {
          const fromFile = "abcdefgh".indexOf(fenBuilderSelectedSquare[0]),
            fromRank = 8 - Number(fenBuilderSelectedSquare[1]);
          fenBuilderBoard[rank][file] = fenBuilderBoard[fromRank][fromFile];
          fenBuilderBoard[fromRank][fromFile] = "";
          fenBuilderSelectedSquare = null;
          renderFenBuilder();
          return;
        }
      }
      if (piece && (piece === piece.toUpperCase() ? "w" : "b") === $("fenBuilderTurn").value)
        fenBuilderSelectedSquare = square;
      else fenBuilderSelectedSquare = null;
      renderFenBuilder();
      return;
    }
    fenBuilderSelectedSquare = null;
    fenBuilderPlace(square, fenBuilderSelected);
  }
  function renderFenBuilder() {
    const root = $("fenBuilderBoard");
    root.innerHTML = "";
    const legal = fenBuilderSelectedSquare ? fenBuilderLegalMoves(fenBuilderSelectedSquare) : [];
    const legalTargets = new Map(legal.map((m) => [m.to, !!m.captured]));
    fenBuilderBoard.forEach((row, r) =>
      row.forEach((piece, c) => {
        const square = "abcdefgh"[c] + (8 - r),
          b = document.createElement("button");
        b.type = "button";
        b.dataset.square = square;
        b.className = "fen-builder-square " + ((r + c) % 2 === 0 ? "light" : "dark");
        if (fenBuilderSelectedSquare === square) b.classList.add("selected");
        if (legalTargets.has(square))
          b.classList.add(legalTargets.get(square) ? "capture" : "legal");
        if (piece) {
          const img = document.createElement("img");
          img.src = pieceAsset(piece === piece.toUpperCase() ? "w" : "b", piece.toLowerCase());
          img.alt =
            (piece === piece.toUpperCase() ? "White " : "Black ") +
            { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" }[
              piece.toLowerCase()
            ];
          img.draggable = false;
          b.appendChild(img);
        }
        if (c === 0) {
          const rank = document.createElement("span");
          rank.className = "fen-builder-coord rank";
          rank.textContent = square[1];
          b.appendChild(rank);
        }
        if (r === 7) {
          const file = document.createElement("span");
          file.className = "fen-builder-coord file";
          file.textContent = square[0];
          b.appendChild(file);
        }
        if (document.documentElement.dataset.boardStyle === "rgb")
          b.style.animationDelay = "-" + (Date.now() % 12000) / 1000 + "s";
        b.onclick = () => fenBuilderClick(square);
        root.appendChild(b);
      })
    );
    updateFenBuilderPreview();
  }
  $("fenBuilderBoard").addEventListener("pointerdown", (e) => {
    const square = e.target.closest && e.target.closest(".fen-builder-square[data-square]");
    if (!square || e.button !== 0) return;
    const from = square.dataset.square,
      file = "abcdefgh".indexOf(from[0]),
      rank = 8 - Number(from[1]),
      piece = fenBuilderBoard[rank]?.[file];
    if (!piece) return;
    fenBuilderDragging = { from, pointerId: e.pointerId };
    try {
      square.setPointerCapture(e.pointerId);
    } catch {}
  });
  window.addEventListener("pointerup", (e) => {
    if (!fenBuilderDragging) return;
    const drag = fenBuilderDragging;
    fenBuilderDragging = null;
    const hit = document.elementFromPoint(e.clientX, e.clientY),
      target =
        hit && hit.closest
          ? hit.closest("#fenBuilderBoard .fen-builder-square[data-square]")
          : null;
    if (!target || target.dataset.square === drag.from) return;
    const fromFile = "abcdefgh".indexOf(drag.from[0]),
      fromRank = 8 - Number(drag.from[1]),
      to = target.dataset.square,
      toFile = "abcdefgh".indexOf(to[0]),
      toRank = 8 - Number(to[1]);
    if (fromFile < 0 || toFile < 0) return;
    fenBuilderBoard[toRank][toFile] = fenBuilderBoard[fromRank][fromFile];
    fenBuilderBoard[fromRank][fromFile] = "";
    fenBuilderSelectedSquare = null;
    fenBuilderSuppressClick = true;
    renderFenBuilder();
    setTimeout(() => {
      fenBuilderSuppressClick = false;
    }, 0);
  });
  function updateFenBuilderPreview() {
    try {
      $("fenBuilderPreview").value = buildFenFromEditor();
    } catch {
      $("fenBuilderPreview").value = "Position incomplete or invalid";
    }
  }
  function openFenBuilder() {
    let position;
    try {
      position = new Chess($("startFenInput").value.trim() || undefined);
    } catch {
      position = new Chess();
    }
    const normalized = position.fen().split(/\s+/);
    fenBuilderBoard = position
      .board()
      .map((row) => row.map((p) => (p ? (p.color === "w" ? p.type.toUpperCase() : p.type) : "")));
    $("fenBuilderTurn").value = normalized[1];
    ["K", "Q", "k", "q"].forEach(
      (right) => ($("fenCastle" + right).checked = normalized[2].includes(right))
    );
    $("fenBuilderEp").value = normalized[3] === "-" ? "" : normalized[3];
    $("fenBuilderHalf").value = normalized[4] || 0;
    $("fenBuilderFull").value = normalized[5] || 1;
    fenBuilderSelected = "Q";
    renderFenBuilderTray();
    renderFenBuilder();
    $("fenBuilderModal").classList.remove("hidden");
  }
  function buildFenFromEditor() {
    const ranks = fenBuilderBoard
      .map((row) => {
        let out = "",
          empty = 0;
        row.forEach((piece) => {
          if (!piece) empty++;
          else {
            if (empty) {
              out += empty;
              empty = 0;
            }
            out += piece;
          }
        });
        if (empty) out += empty;
        return out;
      })
      .join("/");
    const rights =
      ["K", "Q", "k", "q"].filter((right) => $("fenCastle" + right).checked).join("") || "-";
    const ep = $("fenBuilderEp").value.trim() || "-";
    const half = Math.max(0, Number($("fenBuilderHalf").value) || 0),
      full = Math.max(1, Number($("fenBuilderFull").value) || 1);
    const fen = [ranks, $("fenBuilderTurn").value, rights, ep, half, full].join(" ");
    const test = new Chess();
    if (!test.load(fen))
      throw new Error("Invalid FEN. Check the kings, en passant square, and castling rights.");
    return test.fen();
  }
  const closeFenBuilder = () => $("fenBuilderModal").classList.add("hidden");
  $("buildFen").onclick = openFenBuilder;
  $("closeFenBuilder").onclick = closeFenBuilder;
  $("cancelFenBuilder").onclick = closeFenBuilder;
  $("fenBuilderErase").onclick = () => {
    fenBuilderSelected = "erase";
    fenBuilderSelectedSquare = null;
    renderFenBuilderTray();
    renderFenBuilder();
  };
  $("fenBuilderSelect").onclick = () => {
    fenBuilderSelected = "select";
    fenBuilderSelectedSquare = null;
    renderFenBuilderTray();
    renderFenBuilder();
  };
  function flipFenBuilder(direction) {
    if (direction === "horizontal") {
      fenBuilderBoard = fenBuilderBoard.map((row) => row.slice().reverse());
      const ep = $("fenBuilderEp").value.trim();
      if (/^[a-h][1-8]$/.test(ep))
        $("fenBuilderEp").value = String.fromCharCode(97 + 7 - (ep.charCodeAt(0) - 97)) + ep[1];
      const rights = { K: "Q", Q: "K", k: "q", q: "k" },
        oldRights = {
          K: $("fenCastleK").checked,
          Q: $("fenCastleQ").checked,
          k: $("fenCastlek").checked,
          q: $("fenCastleq").checked,
        };
      ["K", "Q", "k", "q"].forEach((right) => {
        $("fenCastle" + right).checked = oldRights[rights[right]];
      });
    } else {
      fenBuilderBoard = fenBuilderBoard.slice().reverse();
      const ep = $("fenBuilderEp").value.trim();
      if (/^[a-h][1-8]$/.test(ep)) $("fenBuilderEp").value = ep[0] + (9 - Number(ep[1]));
    }
    renderFenBuilder();
  }
  $("fenFlipHorizontal").onclick = () => flipFenBuilder("horizontal");
  $("fenFlipVertical").onclick = () => flipFenBuilder("vertical");
  [
    "fenBuilderTurn",
    "fenBuilderEp",
    "fenBuilderHalf",
    "fenBuilderFull",
    "fenCastleK",
    "fenCastleQ",
    "fenCastlek",
    "fenCastleq",
  ].forEach((id) => $(id).addEventListener("input", updateFenBuilderPreview));
  $("applyFenBuilder").onclick = () => {
    try {
      const fen = buildFenFromEditor();
      $("startFenInput").value = fen;
      closeFenBuilder();
      toast("Custom position added to starting FEN.");
    } catch (e) {
      toast("Could not build FEN: " + e.message);
    }
  };
  $("clearFenBuilder").onclick = () => {
    fenBuilderBoard = Array.from({ length: 8 }, () => Array(8).fill(""));
    $("fenBuilderTurn").value = "w";
    ["K", "Q", "k", "q"].forEach((right) => {
      $("fenCastle" + right).checked = false;
    });
    $("fenBuilderEp").value = "";
    $("fenBuilderHalf").value = "0";
    $("fenBuilderFull").value = "1";
    fenBuilderSelected = "Q";
    renderFenBuilder();
  };
  $("validateFen").onclick = () => {
    const raw = $("startFenInput").value.trim();
    if (!raw) {
      toast("Paste a FEN first.");
      return;
    }
    try {
      const test = new Chess();
      if (!test.load(raw)) throw new Error("FEN could not be parsed.");
      $("startFenInput").value = raw.replace(/\s+/g, " ").trim();
      toast("FEN is valid.");
    } catch (e) {
      toast("Invalid FEN: " + e.message);
    }
  };
  $("clearFen").onclick = () => {
    $("startFenInput").value = "";
    toast("Starting position reset to the standard board.");
  };
  $("openGames").onclick = () => {
    renderSaved();
    show("games");
  };
  $("savedRailPlay").onclick = () => $("openPlay").click();
  $("savedRailGames").onclick = () => {
    renderSaved();
    show("games");
  };
  $("savedRailPublished").onclick = () => $("openPublished").click();
  $("savedRailOngoing").onclick = () => $("openOngoing").click();
  $("savedRailSettings").onclick = () => {
    location.href = "/profile.html";
  };
  $("homeAllGames").onclick = () => {
    renderSaved();
    show("games");
  };
  $("importPgn").onclick = () => {
    $("pgnInput").value = "";
    $("pgnModal").classList.remove("hidden");
    $("pgnInput").focus();
  };
  const closePgn = () => $("pgnModal").classList.add("hidden");
  $("closePgn").onclick = closePgn;
  $("cancelPgn").onclick = closePgn;
  $("confirmPgn").onclick = () => {
    const raw = $("pgnInput").value.trim();
    if (!raw) {
      toast("Paste a PGN first.");
      return;
    }
    try {
      const imported = new Chess();
      if (!imported.load_pgn(raw, { sloppy: true })) throw new Error("PGN could not be parsed.");
      const headers = imported.header() || {},
        white = headers.White || "White",
        black = headers.Black || "Black",
        result = headers.Result || "*",
        event = headers.Event || "";
      const startFen = headers.SetUp === "1" && headers.FEN ? headers.FEN : new Chess().fen();
      const moves = imported
        .history({ verbose: true })
        .map((m) => ({ from: m.from, to: m.to, san: m.san, promotion: m.promotion || null }));
      if (!moves.length) throw new Error("The PGN contains no moves.");
      const clocks = parsePgnClockAnnotations(raw, moves.length);
      moves.forEach((m, i) => {
        if (clocks[i] != null) m.clock = clocks[i];
        m.color =
          i % 2 === 0 ? new Chess(startFen).turn() : new Chess(startFen).turn() === "w" ? "b" : "w";
      });
      const whiteElo = readGameElo(raw, headers, "w"),
        blackElo = readGameElo(raw, headers, "b");
      const record = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        name: event && event !== "?" ? event : white + " vs " + black,
        date: new Date().toISOString(),
        mode: "import",
        white,
        black,
        whiteElo,
        blackElo,
        result,
        pgn: raw,
        startFen,
        moves,
        analysis: null,
      };
      const saved = getSaved();
      saved.unshift(record);
      setSaved(saved);
      closePgn();
      renderSaved();
      openReview(record.id);
      toast("PGN imported.");
    } catch (e) {
      toast("Could not import PGN: " + e.message);
    }
  };
  $("liveAnalysisToggle").onclick = () => {
    if (mode === "puzzle") {
      resetLiveAnalysisForPuzzle();
      return;
    }
    liveAnalysisEnabled = !liveAnalysisEnabled;
    liveAnalysisToken++;
    liveAnalysisFen = "";
    if (!liveAnalysisEnabled) {
      $("liveAnalysisStatus").textContent = "Analysis is off.";
      $("liveBestLine").textContent = "Best move: —";
      $("liveEvalScore").textContent = "0.0";
      $("liveEvalFill").style.width = "50%";
      const arrow = $("board").querySelector(".live-analysis-arrow");
      if (arrow) arrow.remove();
    }
    renderLiveAnalysis();
  };
  document.querySelectorAll("[data-home]").forEach((b) => (b.onclick = () => show("home")));
  document
    .querySelectorAll("[data-mode]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          b.dataset.mode === "online"
            ? openOnlineRanked()
            : b.dataset.mode === "local"
              ? startGame("local")
              : openBotPicker(b.dataset.mode))
    );
  $("cancelBotPicker").onclick = () => {
    $("botPicker").classList.add("hidden");
  };
  $("whiteBotType").onchange = updateBotPreview;
  $("blackBotType").onchange = updateBotPreview;
  $("confirmBots").onclick = () => {
    startGame(mode);
  };
  $("exitGame").onclick = () => {
    document.body.classList.remove("puzzle-mode");
    $("puzzlePanel").classList.add("hidden");
    clearTimeout(botTimer);
    $("offlineResultOverlay").classList.add("hidden");
    show("home");
  };
  $("saveGame").onclick = () => {
    if (mode === "puzzle") return;
    saveCurrent();
  };
  $("undo").onclick = () => {
    if (mode !== "local" && game.history().length > 1) {
      game.undo();
      game.undo();
    } else game.undo();
    manualResult = null;
    manualResultReason = null;
    $("offlineResultOverlay").classList.add("hidden");
    selected = null;
    renderMoves();
  };
  $("newGame").onclick = () => {
    if (confirm("Start a new game? Unsaved moves will be lost.")) startGame(mode);
  };
  $("offlineResultNewGame").onclick = () => startGame(mode);
  $("offlineResultHome").onclick = () => {
    $("offlineResultOverlay").classList.add("hidden");
    show("play");
  };
  $("flipBoard").onclick = () => {
    flipped = !flipped;
    renderMoves();
  };
  $("resign").onclick = () => {
    if (mode === "puzzle") return;
    if (!isGameOver(game) && !manualResult) {
      manualResult = game.turn() === "w" ? "0-1" : "1-0";
      manualResultReason = "resigned";
      finishGame();
    }
  };
  $("backToGames").onclick = () => {
    stopAnalysis();
    renderSaved();
    show("games");
  };
  $("exportReviewPgn").onclick = () => {
    if (!reviewGame) return;
    const pgn = buildReviewPgn(reviewGame);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(pgn)
        .then(() => toast("PGN copied, including recorded clocks."))
        .catch(() => prompt("Copy PGN:", pgn));
    } else prompt("Copy PGN:", pgn);
  };
  $("reviewPrev").onclick = () => {
    if (activeVariationId) variationPly = Math.max(0, variationPly - 1);
    else reviewPly = Math.max(0, reviewPly - 1);
    selected = null;
    renderReview();
  };
  $("reviewNext").onclick = () => {
    if (activeVariationId)
      variationPly = Math.min(getVariation(activeVariationId).moves.length, variationPly + 1);
    else reviewPly = Math.min(reviewMoves.length, reviewPly + 1);
    selected = null;
    renderReview();
  };
  $("reviewStart").onclick = () => {
    if (activeVariationId) variationPly = 0;
    else reviewPly = 0;
    selected = null;
    renderReview();
  };
  $("reviewEnd").onclick = () => {
    if (activeVariationId) variationPly = getVariation(activeVariationId).moves.length;
    else reviewPly = reviewMoves.length;
    selected = null;
    renderReview();
  };
  $("newVariation").onclick = createVariation;
  $("variationSelect").onchange = (e) => {
    activeVariationId = e.target.value || null;
    variationPly = activeVariationId ? getVariation(activeVariationId).moves.length : reviewPly;
    selected = null;
    renderReview();
    if (activeVariationId) evaluateVariation();
  };
  $("variationPrev").onclick = () => {
    variationPly = Math.max(0, variationPly - 1);
    selected = null;
    renderReview();
  };
  $("variationNext").onclick = () => {
    const v = getVariation(activeVariationId);
    if (v) variationPly = Math.min(v.moves.length, variationPly + 1);
    selected = null;
    renderReview();
  };
  $("variationReturn").onclick = () => {
    activeVariationId = null;
    selected = null;
    renderReview();
  };
  $("deleteVariation").onclick = () => {
    if (!activeVariationId) return;
    const doomed = new Set([activeVariationId]);
    let changed = true;
    while (changed) {
      changed = false;
      (reviewGame.variations || []).forEach((v) => {
        if (v.parentId && doomed.has(v.parentId) && !doomed.has(v.id)) {
          doomed.add(v.id);
          changed = true;
        }
      });
    }
    reviewGame.variations = reviewGame.variations.filter((v) => !doomed.has(v.id));
    activeVariationId = null;
    variationPly = 0;
    selected = null;
    persistVariations();
    renderReview();
    $("variationStatus").textContent = "Variation and its nested branches deleted.";
  };
  $("variationEval").onclick = evaluateVariation;
  $("reanalyze").onclick = () => {
    const a = getSaved().find((g) => g.id === reviewGame.id);
    if (a) {
      a.analysis = null;
      setSaved(getSaved().map((g) => (g.id === a.id ? a : g)));
      reviewGame = a;
    } else if (window.__chessiteAdminRecord && window.__chessiteAdminRecord.id === reviewGame.id) {
      window.__chessiteAdminRecord.analysis = null;
      reviewGame = window.__chessiteAdminRecord;
    } else return;
    clearAnalysisUI();
    runAnalysis();
  };
  $("cancelAnalysis").onclick = stopAnalysis;
  document.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        document
          .querySelectorAll("[data-tab]")
          .forEach((x) => x.classList.toggle("active", x === b));
        $("movesPanel").classList.toggle("hidden", b.dataset.tab !== "moves");
        $("detailsPanel").classList.toggle("hidden", b.dataset.tab !== "details");
      })
  );
  const publicGameId = new URLSearchParams(location.search).get("public");
  if (publicGameId) {
    document.body.classList.add("public-game");
    fetch("/api/public-games/" + encodeURIComponent(publicGameId))
      .then(async (response) => {
        const data = await response.json().catch(() => ({ error: "Invalid server response." }));
        if (!response.ok) throw new Error(data.error || "Could not load this game.");
        const record = data.game;
        if (!record || !Array.isArray(record.moves))
          throw new Error("This published game is invalid.");
        record.id = "public-" + publicGameId;
        record.publicId = publicGameId;
        record.publisher = data.publisher || "Guest";
        record.likes = data.likes || 0;
        record.liked = !!data.liked;
        record.favorited = !!data.favorited;
        window.__chessitePublicRecord = record;
        openReview(record.id, true);
        $("backToGames").textContent = "← Chessite home";
        $("backToGames").onclick = () => (location.href = "/");
        $("publishGame").classList.add("hidden");
        $("unpublishGame").classList.add("hidden");
        $("publishStatus").classList.add("hidden");
      })
      .catch((error) => {
        show("review");
        $("reviewTitle").textContent = "Game unavailable";
        $("analysisStatus").textContent = error.message;
      });
  }
  const adminGameId = new URLSearchParams(location.search).get("adminGame");
  if (adminGameId) {
    document.body.classList.add("public-game");
    const adminUsername = new URLSearchParams(location.search).get("username") || "";
    fetch(
      "/api/admin/user-game?id=" +
        encodeURIComponent(adminGameId) +
        "&username=" +
        encodeURIComponent(adminUsername),
      { credentials: "same-origin", cache: "no-store" }
    )
      .then(async (response) => {
        const data = await response.json().catch(() => ({ error: "Invalid server response." }));
        if (!response.ok) throw new Error(data.error || "Could not load this game.");
        const record = data.game;
        if (!record || !Array.isArray(record.moves)) throw new Error("This saved game is invalid.");
        record.id = "admin-" + adminGameId;
        window.__chessiteAdminRecord = record;
        openReview(record.id, true);
        $("backToGames").textContent = "← Player profile";
        $("backToGames").onclick = () =>
          (location.href = "/user.html?username=" + encodeURIComponent(adminUsername));
        $("publishGame").classList.add("hidden");
        $("unpublishGame").classList.add("hidden");
        $("publishStatus").classList.add("hidden");
      })
      .catch((error) => {
        show("review");
        $("reviewTitle").textContent = "Game unavailable";
        $("analysisStatus").textContent = error.message;
      });
  }
  window.addEventListener("beforeunload", () => {
    if (engine) engine.terminate();
  });
  const blunderfishFallback = new URLSearchParams(location.search);
  if (blunderfishFallback.get("blunderfish") === "1") {
    const requestedTimeControl = blunderfishFallback.get("timeControl") || "5+0";
    fillBotSelect($("whiteBotType"));
    $("whiteBotType").value = "blunderfish";
    $("side").value = "w";
    if (
      ![...$("localTimeControl").options].some((option) => option.value === requestedTimeControl)
    ) {
      const option = document.createElement("option");
      option.value = requestedTimeControl;
      option.textContent = requestedTimeControl;
      $("localTimeControl").appendChild(option);
    }
    $("localTimeControl").value = requestedTimeControl;
    $("timeControlEnabled").checked = requestedTimeControl !== "inf";
    $("localTimeControl").disabled = requestedTimeControl === "inf";
    startGame("bot");
    $("gameTitle").textContent = "Blunderfish · Unrated";
    $("gameDetails").textContent =
      "Unrated matchmaking fallback. No online rating changes. Time control: " +
      (requestedTimeControl === "inf" ? "Infinite" : requestedTimeControl) +
      ".";
    history.replaceState(null, "", "/");
  }
  renderHomeRecent();
  syncPuzzleRating();
})();
