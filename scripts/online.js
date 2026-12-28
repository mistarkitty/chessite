(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let accountAppearance = null;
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
      };
      document.documentElement.dataset.siteTheme = u.site_theme || "classic";
      applyBoardStyle();
      if (game) renderBoard();
    })
    .catch(() => {});
  window.addEventListener("storage", (e) => {
    if (e.key === "chessite-board-style") applyBoardStyle();
  });
  let authMode = "login",
    user = null,
    pollHandle = null,
    queued = false,
    activeMatch = null,
    matchMeta = null,
    game = null,
    selected = null,
    gamePoll = null,
    gameRefreshBusy = false,
    submitting = false,
    processingPremoves = false,
    premoves = [],
    viewPly = null,
    dragState = null,
    boardArrows = [],
    boardCircles = [],
    boardAnnotationDrag = null,
    suppressNextClick = false,
    lastRattledCheck = null,
    lastRenderedPly = null,
    puzzleBattlePoll = null,
    puzzleBattleState = null,
    puzzleBattleSelected = null,
    puzzleBattleSubmitting = false;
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
  function playLastMoveSound(previous, next) {
    if (!next) return;
    const newlyFinished = next.status === "finished" && previous?.status !== "finished";
    if (newlyFinished) {
      if (next.result === "draw") playSound("draw");
      else if (next.reason === "checkmate") playSound("checkmate");
    }
    if (!previous || next.moves.length <= previous.moves.length) return;
    const last = next.moves[next.moves.length - 1],
      san = last?.san || "";
    if ((newlyFinished && next.result === "draw") || (newlyFinished && next.reason === "checkmate"))
      return;
    if (san.includes("#")) playSound("checkmate");
    else if (san.includes("+")) playSound("check");
    else if (san.includes("x")) playSound("capture");
    else playSound("move");
  }
  const pieces = {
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
  async function request(path, options = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "content-type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const raw = await res.text();
    let data;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      const type = res.headers.get("content-type") || "unknown content type",
        detail = raw.replace(/\\s+/g, " ").slice(0, 180);
      throw new Error(
        "Server returned an invalid response (HTTP " +
          res.status +
          ", " +
          type +
          ")" +
          (detail ? ": " + detail : ".")
      );
    }
    if (!res.ok) throw new Error(data.error || "Request failed (HTTP " + res.status + ").");
    return data;
  }
  function notice(message, error = false) {
    $("notice").textContent = message;
    $("notice").classList.toggle("error", error);
  }
  function renderPlayerIdentity(avatarId, nameId, ratingId, player, ratingText) {
    const avatar = $(avatarId),
      name = $(nameId),
      rating = $(ratingId);
    if (!avatar || !name || !rating) return;
    const username = String(player?.username || "Player");
    const avatarUrl = player?.avatar_data || player?.avatarData || player?.avatar || "";
    avatar.replaceChildren();
    if (avatarUrl) {
      const image = document.createElement("img");
      image.src = avatarUrl;
      image.alt = username + " profile picture";
      image.onerror = () => {
        avatar.textContent = username.trim().charAt(0).toUpperCase() || "?";
      };
      avatar.appendChild(image);
    } else {
      avatar.textContent = username.trim().charAt(0).toUpperCase() || "?";
      avatar.setAttribute("aria-label", username + " default avatar");
    }
    name.replaceChildren();
    const link = document.createElement("a");
    link.className = "profile-player-link";
    link.href = "/user.html?username=" + encodeURIComponent(username);
    link.textContent = username;
    name.appendChild(link);
    rating.textContent = ratingText || "";
    rating.classList.toggle("hidden", !ratingText);
  }
  function renderCompactIdentity(container, player) {
    if (!container) return;
    container.replaceChildren();
    const username = String(player?.username || "Player");
    const avatarUrl = player?.avatar_data || player?.avatarData || player?.avatar || "";
    const avatar = document.createElement(avatarUrl ? "img" : "span");
    avatar.className = "avatar";
    if (avatarUrl) {
      avatar.src = avatarUrl;
      avatar.alt = username + " profile picture";
      avatar.onerror = () => {
        avatar.removeAttribute("src");
        avatar.textContent = username.charAt(0).toUpperCase() || "?";
      };
    } else avatar.textContent = username.charAt(0).toUpperCase() || "?";
    const link = document.createElement("a");
    link.className = "profile-player-link";
    link.href = "/user.html?username=" + encodeURIComponent(username);
    link.textContent = username;
    container.append(avatar, link);
  }
  function renderUser(u) {
    user = u;
    $("queueBtn").disabled = !u;
    $("puzzleBattleJoinBtn").disabled = !u;
    $("blunderfishFallbackBtn")?.classList.toggle("hidden", !u);
    if (!u) {
      notice("Sign in through Profile Settings to play ranked.");
      return;
    }
    notice("Signed in as " + u.username + ".");
  }
  async function loadLeaderboard() {
    try {
      const category = $("leaderboardCategory").value;
      const data = await request("/api/leaderboard?category=" + encodeURIComponent(category));
      $("leaderboard").innerHTML = "";
      if (!data.players.length) {
        $("leaderboard").innerHTML =
          '<tr><td colspan="4" class="muted">No ranked players yet.</td></tr>';
        return;
      }
      data.players.forEach((p, i) => {
        const tr = document.createElement("tr"),
          rank = document.createElement("td");
        rank.textContent = i + 1;
        tr.appendChild(rank);
        const name = document.createElement("td"),
          wrap = document.createElement("span");
        wrap.className = "player-name";
        const avatar = p.avatar_data
          ? document.createElement("img")
          : document.createElement("span");
        avatar.className = "avatar";
        if (p.avatar_data) {
          avatar.src = p.avatar_data;
          avatar.alt = "";
          avatar.onerror = () => {
            const fallback = document.createElement("span");
            fallback.className = "avatar";
            fallback.textContent = (p.username || "?").trim().charAt(0).toUpperCase();
            fallback.setAttribute("aria-label", fallback.textContent + " default avatar");
            avatar.replaceWith(fallback);
          };
        } else {
          avatar.textContent = (p.username || "?").trim().charAt(0).toUpperCase();
          avatar.setAttribute("aria-label", avatar.textContent + " default avatar");
        }
        wrap.appendChild(avatar);
        const flagCode = (p.country_code || "").trim().toLowerCase();
        if (/^[a-z]{2}$/.test(flagCode)) {
          const flag = document.createElement("img");
          flag.className = "leaderboard-flag";
          flag.alt = flagCode.toUpperCase() + " flag";
          flag.title = flagCode.toUpperCase();
          flag.src = "https://flagcdn.com/" + flagCode + ".svg";
          flag.onerror = () => {
            if (!flag.dataset.fallback) {
              flag.dataset.fallback = "1";
              flag.src =
                "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/" + flagCode + ".svg";
              return;
            }
            const code = document.createElement("span");
            code.className = "leaderboard-flag-code";
            code.textContent = flagCode.toUpperCase();
            code.title = flagCode.toUpperCase() + " flag unavailable";
            flag.replaceWith(code);
          };
          wrap.appendChild(flag);
        }
        if (p.chess_title) {
          const title = document.createElement("span");
          title.className = "leaderboard-title-badge";
          title.textContent = p.chess_title;
          title.title = "FIDE title";
          wrap.appendChild(title);
        }
        const label = document.createElement("a");
        label.textContent = p.username;
        label.href = "/user.html?username=" + encodeURIComponent(p.username);
        label.className = "profile-player-link";
        wrap.appendChild(label);
        name.appendChild(wrap);
        tr.appendChild(name);
        [category === "puzzle" ? "—" : `${p.wins}-${p.losses}-${p.draws}`, p.rating].forEach(
          (v) => {
            const td = document.createElement("td");
            td.textContent = v;
            tr.appendChild(td);
          }
        );
        $("leaderboard").appendChild(tr);
      });
    } catch (e) {
      $("leaderboard").innerHTML =
        '<tr><td colspan="4" class="muted">Ranked service is not connected yet.</td></tr>';
    }
  }
  function stopQueue() {
    if (pollHandle) clearInterval(pollHandle);
    pollHandle = null;
    queued = false;
  }
  function showQueue(status) {
    $("queueStatus").textContent = status;
    $("queueBtn").classList.toggle("hidden", queued);
    $("leaveBtn").classList.toggle("hidden", !queued);
    $("rankedMode").disabled = queued;
    $("blunderfishFallbackBtn")?.classList.toggle("hidden", !user);
  }
  async function acceptMatch(match) {
    stopQueue();
    matchMeta = match;
    activeMatch = match.id;
    $("puzzleBattleView").classList.add("hidden");
    $("lobby").classList.add("hidden");
    $("gameView").classList.remove("hidden");
    $("gameTitle").textContent = "Playing " + match.opponent;
    $("gameSubtitle").textContent = match.timeControl;
    renderPlayerIdentity(
      "opponentAvatar",
      "opponentName",
      "opponentRating",
      {
        username: match.opponent,
        avatar_data: match.opponentAvatar,
      },
      "Elo " + (match.opponentRating ?? "—")
    );
    const tc = String(match.timeControl || "");
    const myRating = /^(30m|1h|inf)/.test(tc)
      ? user?.classical_rating
      : /^(10s|30\+|15\+)/.test(tc)
        ? user?.ultrabullet_rating
        : Number(tc.split("+")[0]) <= 2
          ? user?.bullet_rating
          : Number(tc.split("+")[0]) <= 5
            ? user?.blitz_rating
            : user?.rapid_rating;
    renderPlayerIdentity(
      "myPlayerAvatar",
      "myPlayerName",
      "myPlayerRating",
      user,
      "Elo " + (myRating ?? user?.rating ?? "—")
    );
    $("mySide").textContent = "You are " + match.color;
    $("gameResult").classList.add("hidden");
    selected = null;
    premoves = [];
    viewPly = null;
    await refreshGame();
    if (gamePoll) clearInterval(gamePoll);
    gamePoll = setInterval(refreshGame, 500);
  }
  async function pollQueue() {
    if (!queued) return;
    try {
      const tc = encodeURIComponent($("timeControl").value),
        rated = $("rankedMode").checked ? "1" : "0",
        data = await request("/api/queue/status?timeControl=" + tc + "&rated=" + rated);
      if (data.status === "matched") {
        await acceptMatch(data.match);
      } else if (data.status === "queued") {
        showQueue("Waiting for another player… queue position " + data.position);
      } else {
        stopQueue();
        showQueue("You are not in the queue.");
      }
    } catch (e) {
      stopQueue();
      showQueue(e.message);
      notice(e.message, true);
    }
  }
  $("puzzleBattleJoinBtn").onclick = joinPuzzleBattle;
  $("puzzleBattleCancelBtn").onclick = leavePuzzleBattle;
  $("battleLeaveBtn").onclick = leavePuzzleBattle;
  $("leaderboardCategory").onchange = loadLeaderboard;
  $("blunderfishFallbackBtn").onclick = async () => {
    if (!user) return;
    const timeControl = $("timeControl").value;
    if (queued) {
      try {
        await request("/api/queue/leave", {
          method: "POST",
          body: JSON.stringify({
            timeControl,
            rated: $("rankedMode").checked,
          }),
        });
      } catch (e) {
        notice("Could not leave matchmaking: " + e.message, true);
        return;
      }
      stopQueue();
    }
    const params = new URLSearchParams({
      blunderfish: "1",
      timeControl,
      rated: "0",
    });
    location.href = "/?" + params.toString();
  };
  $("queueBtn").onclick = async () => {
    if (!user) return;
    try {
      const tc = $("timeControl").value;
      const data = await request("/api/queue/join", {
        method: "POST",
        body: JSON.stringify({ timeControl: tc, rated: $("rankedMode").checked }),
      });
      if (data.status === "matched") {
        await acceptMatch(data.match);
        return;
      }
      queued = true;
      showQueue("Finding an opponent…");
      pollHandle = setInterval(pollQueue, 3000);
      await pollQueue();
    } catch (e) {
      notice(e.message, true);
    }
  };
  $("leaveBtn").onclick = async () => {
    try {
      await request("/api/queue/leave", {
        method: "POST",
        body: JSON.stringify({
          timeControl: $("timeControl").value,
          rated: $("rankedMode").checked,
        }),
      });
      stopQueue();
      showQueue("Search cancelled.");
    } catch (e) {
      notice(e.message, true);
    }
  };
  $("sendChallengeBtn").onclick = async () => {
    if (!user) {
      $("challengeStatus").textContent = "Sign in first.";
      return;
    }
    try {
      const result = await request("/api/challenges", {
        method: "POST",
        body: JSON.stringify({
          username: $("challengeUsername").value.trim(),
          timeControl: $("timeControl").value,
          rated: $("rankedMode").checked,
          fen: $("challengeFen").value.trim() || undefined,
        }),
      });
      $("challengeStatus").textContent = "Challenge sent to " + result.username + ".";
    } catch (e) {
      $("challengeStatus").textContent = e.message;
    }
  };
  function battleObjective(themes) {
    const tags = new Set(themes || []);
    const map = [
      ["mateIn1", "Find mate in one."],
      ["mateIn2", "Find mate in two."],
      ["fork", "Find a fork."],
      ["skewer", "Find a skewer."],
      ["pin", "Find a pin."],
      ["discoveredAttack", "Find a discovered attack."],
      ["backRankMate", "Find the back-rank mate."],
      ["hangingPiece", "Win the hanging piece."],
      ["deflection", "Deflect the defender."],
      ["sacrifice", "Find the winning sacrifice."],
    ];
    return map.find(([tag]) => tags.has(tag))?.[1] || "Find the best move.";
  }
  function stopPuzzleBattlePolling() {
    if (puzzleBattlePoll) clearInterval(puzzleBattlePoll);
    puzzleBattlePoll = null;
  }
  function showPuzzleBattleView(show) {
    $("lobby").classList.toggle("hidden", show);
    $("gameView").classList.add("hidden");
    $("puzzleBattleView").classList.toggle("hidden", !show);
  }
  async function joinPuzzleBattle() {
    if (!user) return;
    $("puzzleBattleJoinBtn").disabled = true;
    $("puzzleBattleQueueStatus").textContent = "Finding a similarly rated opponent…";
    try {
      const data = await request("/api/puzzle-battles/join", {
        method: "POST",
        body: "{}",
      });
      if (data.status === "active" && data.battle) {
        stopPuzzleBattlePolling();
        puzzleBattleState = data.battle;
        showPuzzleBattleView(true);
        renderPuzzleBattle();
        puzzleBattlePoll = setInterval(pollPuzzleBattle, 900);
      } else {
        $("puzzleBattleCancelBtn").classList.remove("hidden");
        $("puzzleBattleQueueStatus").textContent = "Searching for an opponent…";
        puzzleBattlePoll = setInterval(pollPuzzleBattle, 1000);
      }
    } catch (e) {
      $("puzzleBattleJoinBtn").disabled = false;
      $("puzzleBattleQueueStatus").textContent = e.message;
    }
  }
  async function pollPuzzleBattle() {
    try {
      const data = await request("/api/puzzle-battles/status");
      if (data.status === "queued") {
        $("puzzleBattleQueueStatus").textContent =
          "Searching for an opponent… queue position " + data.position;
        return;
      }
      if (data.status === "active" && data.battle) {
        puzzleBattleState = data.battle;
        $("puzzleBattleCancelBtn").classList.add("hidden");
        showPuzzleBattleView(true);
        renderPuzzleBattle();
        return;
      }
      if (data.status === "finished" && data.battle) {
        puzzleBattleState = data.battle;
        renderPuzzleBattle();
        stopPuzzleBattlePolling();
        return;
      }
      stopPuzzleBattlePolling();
      puzzleBattleState = null;
      $("puzzleBattleCancelBtn").classList.add("hidden");
      $("puzzleBattleJoinBtn").disabled = !user;
      $("puzzleBattleQueueStatus").textContent = "Not in a Puzzle Battle.";
      showPuzzleBattleView(false);
    } catch (e) {
      $("battleStatus").textContent = e.message;
    }
  }
  function renderPuzzleBattle() {
    const state = puzzleBattleState;
    if (!state) return;
    const own = state.you;
    const opponent = state.opponent || {};
    renderCompactIdentity($("battleOpponentName"), opponent);
    $("battleOpponentRating").textContent = "Puzzle Battle Elo " + (opponent.rating || 1000);
    const battleOwnName = $("battleYourIdentity");
    if (battleOwnName) renderCompactIdentity(battleOwnName, user);
    const battleTheirName = $("battleTheirIdentity");
    if (battleTheirName) renderCompactIdentity(battleTheirName, opponent);
    $("battleYourScore").textContent = own.score + " solved";
    $("battleTheirScore").textContent = (opponent.score || 0) + " solved";
    const ownFinalRating =
      state.ratingChange === null ? own.rating : own.rating + state.ratingChange;
    $("battleYourRating").textContent = "Rating " + ownFinalRating;
    $("battleTheirRating").textContent =
      "Rating " +
      (state.ratingChange === null
        ? opponent.rating || 1000
        : (opponent.rating || 1000) - state.ratingChange);
    $("battleMistakes").textContent = "Mistakes: " + own.mistakes + " / 3";
    const seconds = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
    $("battleTimer").textContent =
      String(Math.floor(seconds / 60)).padStart(2, "0") +
      ":" +
      String(seconds % 60).padStart(2, "0");
    if (state.status === "finished") {
      const won = state.result?.winnerId === user.id;
      $("battleStatus").textContent =
        state.result?.winnerId === null ? "Draw." : won ? "You won!" : "You lost.";
      if (state.ratingChange !== null)
        $("battleStatus").textContent +=
          " Rating " + (state.ratingChange > 0 ? "+" : "") + state.ratingChange + ".";
      $("battlePrompt").textContent = "Battle complete.";
      $("battlePuzzleCount").textContent = "Solved " + own.score + " puzzles";
      $("battleLeaveBtn").textContent = "Back to lobby";
      $("battleBoard").innerHTML = "";
      return;
    }
    $("battleLeaveBtn").textContent = "Leave battle";
    if (!state.puzzle) {
      $("battleStatus").textContent =
        own.mistakes >= 3
          ? "Three mistakes. You are out. Waiting for the result…"
          : own.waitingForPuzzle
            ? "Preparing the next puzzle…"
            : "Your run is complete. Waiting for the result…";
      $("battleBoard").innerHTML = "";
      return;
    }
    $("battlePrompt").textContent = battleObjective(state.puzzle.themes);
    $("battlePuzzleCount").textContent =
      "Puzzle " + state.puzzle.number + " · " + state.puzzle.rating + " puzzle rating";
    $("battleStatus").textContent = "Solve the position before your opponent.";
    const chess = new Chess(own.fen);
    const board = parseFen(own.fen);
    const blackBottom = own.fen.split(" ")[1] === "b";
    $("battleBoard").innerHTML = "";
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = blackBottom ? 7 - vr : vr;
        const c = blackBottom ? 7 - vc : vc;
        const piece = board[r][c];
        const square = document.createElement("button");
        square.type = "button";
        square.className = "sq " + ((r + c) % 2 === 0 ? "light" : "dark");
        const algebraic = String.fromCharCode(97 + c) + (8 - r);
        if (boardCircles.includes(algebraic)) sq.classList.add("circle-highlight");
        if (puzzleBattleSelected === algebraic) square.classList.add("selected");
        if (puzzleBattleSelected) {
          const moves = chess.moves({ square: puzzleBattleSelected, verbose: true });
          if (moves.some((move) => move.to === algebraic)) square.classList.add("legal");
        }
        if (piece) {
          const image = document.createElement("img");
          image.className = "piece";
          image.src = pieceAsset(piece === piece.toUpperCase() ? "w" : "b", piece);
          image.alt = piece;
          square.appendChild(image);
        }
        if (vc === 0) {
          const rank = document.createElement("span");
          rank.className = "coords rank";
          rank.textContent = algebraic[1];
          square.appendChild(rank);
        }
        if (vr === 7) {
          const file = document.createElement("span");
          file.className = "coords file";
          file.textContent = algebraic[0];
          square.appendChild(file);
        }
        square.onclick = () => clickPuzzleBattleSquare(algebraic, piece);
        $("battleBoard").appendChild(square);
      }
    }
  }
  async function clickPuzzleBattleSquare(square, piece) {
    if (!puzzleBattleState || puzzleBattleState.status !== "active" || puzzleBattleSubmitting)
      return;
    const own = puzzleBattleState.you;
    const chess = new Chess(own.fen);
    if (puzzleBattleSelected) {
      const legal = chess
        .moves({ square: puzzleBattleSelected, verbose: true })
        .find((move) => move.to === square);
      if (legal) {
        const move = puzzleBattleSelected + square + (legal.promotion || "");
        puzzleBattleSelected = null;
        await sendPuzzleBattleMove(move);
        return;
      }
    }
    if (
      piece &&
      ((own.fen.split(" ")[1] === "w" && piece === piece.toUpperCase()) ||
        (own.fen.split(" ")[1] === "b" && piece === piece.toLowerCase()))
    ) {
      puzzleBattleSelected = square;
    } else puzzleBattleSelected = null;
    renderPuzzleBattle();
  }
  async function sendPuzzleBattleMove(move) {
    puzzleBattleSubmitting = true;
    try {
      const data = await request("/api/puzzle-battles/answer", {
        method: "POST",
        body: JSON.stringify({ move }),
      });
      puzzleBattleState = data.battle;
      renderPuzzleBattle();
      if (data.status !== "finished") {
        $("battleStatus").textContent =
          !data.correct && data.battle?.you?.mistakes >= 3
            ? "Three mistakes. You are out. Waiting for the result…"
            : data.correct
              ? "Correct!"
              : "Incorrect. Keep going.";
      }
    } catch (e) {
      $("battleStatus").textContent = e.message;
    } finally {
      puzzleBattleSubmitting = false;
    }
  }
  async function leavePuzzleBattle() {
    if (
      puzzleBattleState?.status === "active" &&
      !confirm("Leave this battle? This counts as a forfeit.")
    )
      return;
    try {
      await request("/api/puzzle-battles/leave", { method: "POST", body: "{}" });
      stopPuzzleBattlePolling();
      puzzleBattleState = null;
      puzzleBattleSelected = null;
      showPuzzleBattleView(false);
      $("puzzleBattleJoinBtn").disabled = !user;
      $("puzzleBattleCancelBtn").classList.add("hidden");
      $("puzzleBattleQueueStatus").textContent = "Battle ended.";
    } catch (e) {
      $("battleStatus").textContent = e.message;
    }
  }
  async function restorePuzzleBattle() {
    try {
      const data = await request("/api/puzzle-battles/status");
      if (data.status === "queued") {
        $("puzzleBattleJoinBtn").disabled = true;
        $("puzzleBattleCancelBtn").classList.remove("hidden");
        $("puzzleBattleQueueStatus").textContent =
          "Searching for an opponent… queue position " + data.position;
        puzzleBattlePoll = setInterval(pollPuzzleBattle, 1000);
      } else if ((data.status === "active" || data.status === "finished") && data.battle) {
        puzzleBattleState = data.battle;
        if (data.status === "active") puzzleBattlePoll = setInterval(pollPuzzleBattle, 900);
        showPuzzleBattleView(true);
        renderPuzzleBattle();
      }
    } catch {}
  }
  function parseFen(fen) {
    const rows = fen.split(" ")[0].split("/");
    const board = [];
    for (const row of rows) {
      const line = [];
      for (const c of row) {
        if (/[1-8]/.test(c)) {
          for (let i = 0; i < Number(c); i++) line.push(null);
        } else line.push(c);
      }
      board.push(line);
    }
    return board;
  }
  function renderMaterial(fen) {
    const board = parseFen(fen),
      values = { p: 1, n: 3, b: 3, r: 5, q: 9 },
      starting = { p: 8, n: 2, b: 2, r: 2, q: 1 },
      counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } },
      totals = { w: 0, b: 0 };
    for (const row of board)
      for (const piece of row) {
        if (!piece) continue;
        const color = piece === piece.toUpperCase() ? "w" : "b",
          type = piece.toLowerCase();
        if (values[type]) {
          counts[color][type]++;
          totals[color] += values[type];
        }
      }
    const diff = totals.w - totals.b;
    for (const [id, color] of [
      ["opponentMaterial", matchMeta.color === "white" ? "b" : "w"],
      ["myMaterial", matchMeta.color === "white" ? "w" : "b"],
    ]) {
      const box = $(id);
      box.innerHTML = "";
      const lead = color === "w" ? diff : -diff;
      if (lead <= 0) continue;
      const opponent = color === "w" ? "b" : "w",
        missing = [];
      for (const type of ["q", "r", "b", "n", "p"]) {
        for (let i = 0; i < Math.max(0, starting[type] - counts[opponent][type]); i++)
          missing.push(type);
      }
      missing.forEach((type) => {
        const img = document.createElement("img");
        img.src = pieceAsset(opponent === "w" ? "w" : "b", type);
        img.alt = "Captured " + type;
        img.title = "Captured " + type;
        box.appendChild(img);
      });
      const score = document.createElement("span");
      score.className = "material-score";
      score.textContent = "+" + lead;
      box.appendChild(score);
    }
  }
  function captureOnlinePieces() {
    return Array.from($("board").querySelectorAll(".sq .piece")).map((piece) => ({
      src: piece.src,
      square:
        String.fromCharCode(97 + Number(piece.parentElement.dataset.col)) +
        (8 - Number(piece.parentElement.dataset.row)),
      rect: piece.getBoundingClientRect(),
      clone: piece.cloneNode(true),
    }));
  }
  function animateOnlinePieces(previous, last, enabled) {
    const movement = localStorage.getItem("chessite-piece-movement") || "medium";
    if (!enabled || movement === "none" || !previous.length || !last?.from || !last?.to) return;
    const old = previous.find((item) => item.square === last.from);
    const piece = Array.from($("board").querySelectorAll(".sq .piece")).find((item) => {
      const square =
        String.fromCharCode(97 + Number(item.parentElement.dataset.col)) +
        (8 - Number(item.parentElement.dataset.row));
      return square === last.to;
    });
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
  }
  function projectedPremoveBoard() {
    const board = parseFen(game?.fen || "");
    if (!board || !premoves.length) return board;
    for (const move of premoves) {
      const fromFile = move.from.charCodeAt(0) - 97,
        fromRank = 8 - Number(move.from[1]),
        toFile = move.to.charCodeAt(0) - 97,
        toRank = 8 - Number(move.to[1]);
      if (
        fromRank < 0 ||
        fromRank > 7 ||
        fromFile < 0 ||
        fromFile > 7 ||
        toRank < 0 ||
        toRank > 7 ||
        toFile < 0 ||
        toFile > 7
      )
        continue;
      const piece = board[fromRank]?.[fromFile];
      if (!piece) continue;
      board[fromRank][fromFile] = null;
      board[toRank][toFile] = move.promotion
        ? piece === piece.toUpperCase()
          ? move.promotion.toUpperCase()
          : move.promotion.toLowerCase()
        : piece;
    }
    return board;
  }
  function renderBoard(animateOpponentMove = false) {
    if (!game) return;
    const shownPly = viewPly === null ? game.moves.length : Math.min(viewPly, game.moves.length),
      shownFen = game.historyFens?.[shownPly] || game.fen,
      board = parseFen(shownFen),
      projectedBoard =
        shownPly === game.moves.length && game.turn !== matchMeta.color
          ? projectedPremoveBoard()
          : board,
      white = matchMeta.color === "white",
      last = shownPly > 0 ? game.moves[shownPly - 1] : null,
      checkedKing =
        shownPly === game.moves.length && last && /[+#]$/.test(last.san || "")
          ? (() => {
              const king = game.turn === "white" ? "K" : "k";
              for (let r = 0; r < 8; r++)
                for (let c = 0; c < 8; c++)
                  if (board[r][c] === king) return String.fromCharCode(97 + c) + (8 - r);
              return null;
            })()
          : null;
    const previousPieces = captureOnlinePieces();
    const boardElement = $("board");
    boardElement.oncontextmenu = (e) => e.preventDefault();
    boardElement.onpointerdown = (e) => {
      if (e.button !== 2 || !game) return;
      const square = e.target.closest && e.target.closest(".sq[data-row][data-col]");
      if (!square) return;
      e.preventDefault();
      const r = Number(square.dataset.row),
        c = Number(square.dataset.col);
      boardAnnotationDrag = {
        from: String.fromCharCode(97 + c) + (8 - r),
        startX: e.clientX,
        startY: e.clientY,
      };
    };
    lastRenderedPly = shownPly;
    if (!checkedKing) lastRattledCheck = null;
    renderMaterial(shownFen);
    $("board").dataset.fen = shownFen;
    $("board").innerHTML = "";
    for (let vr = 0; vr < 8; vr++)
      for (let vc = 0; vc < 8; vc++) {
        const r = white ? vr : 7 - vr,
          c = white ? vc : 7 - vc,
          p = board[r][c],
          sq = document.createElement("button");
        sq.type = "button";
        sq.dataset.row = r;
        sq.dataset.col = c;
        sq.className = "sq " + ((r + c) % 2 === 0 ? "light" : "dark");
        const algebraic = String.fromCharCode(97 + c) + (8 - r);
        if (
          algebraic === checkedKing &&
          localStorage.getItem("chessite-king-rattling") === "true" &&
          lastRattledCheck !== checkedKing
        ) {
          sq.classList.add("in-check");
          lastRattledCheck = checkedKing;
        }
        if (document.documentElement.dataset.boardStyle === "rgb")
          sq.style.animationDelay = "-" + (Date.now() % 12000) / 1000 + "s";
        if (selected && selected.r === r && selected.c === c) sq.classList.add("selected");
        if (last && (last.from === algebraic || last.to === algebraic)) sq.classList.add("last");
        const premoveFromIndex = premoves.findIndex((m) => m.from === algebraic),
          premoveToIndex = premoves.findIndex((m) => m.to === algebraic);
        if (premoveFromIndex >= 0) {
          sq.classList.add("premove-origin");
          sq.dataset.premoveFrom = String(premoveFromIndex + 1);
        }
        if (premoveToIndex >= 0) {
          sq.classList.add("premove-destination");
          const marker = document.createElement("span");
          marker.className = "premove-marker";
          marker.textContent = String(premoveToIndex + 1);
          sq.appendChild(marker);
        }
        const legalTargets =
          selected && shownPly === game.moves.length
            ? (game.legalMoves || []).filter(
                (m) => m.from === String.fromCharCode(97 + selected.c) + (8 - selected.r)
              )
            : [];
        const legalTarget = legalTargets.find((m) => m.to === algebraic);
        if (legalTarget) {
          sq.classList.add("legal");
          if (legalTarget.capture) sq.classList.add("capture-target");
        }
        if (p) {
          const piece = document.createElement("img");
          piece.className = "piece";
          piece.src = pieceAsset(p === p.toUpperCase() ? "w" : "b", p);
          piece.alt =
            (p === p.toUpperCase() ? "White " : "Black ") +
            { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" }[
              p.toLowerCase()
            ];
          const ownPiece =
            matchMeta.color === "white" ? p === p.toUpperCase() : p === p.toLowerCase();
          piece.draggable = false;
          sq.appendChild(piece);
          if (
            ownPiece &&
            game.status !== "finished" &&
            (!premoves.length || projectedBoard?.[r]?.[c] === p)
          )
            sq.addEventListener("pointerdown", (e) => {
              if (e.button !== 0 || submitting) return;
              e.preventDefault();
              e.stopPropagation();
              startPieceDrag(e, r, c, p);
            });
        }
        const projectedPiece = projectedBoard?.[r]?.[c];
        const projectedIsMine =
          projectedPiece &&
          (matchMeta.color === "white"
            ? projectedPiece === projectedPiece.toUpperCase()
            : projectedPiece === projectedPiece.toLowerCase());
        if (premoves.length && projectedIsMine && projectedPiece !== p) {
          const ghostPiece = document.createElement("img");
          ghostPiece.className = "premove-piece";
          ghostPiece.src = pieceAsset(
            projectedPiece === projectedPiece.toUpperCase() ? "w" : "b",
            projectedPiece
          );
          ghostPiece.alt = "Projected premove piece";
          sq.appendChild(ghostPiece);
          sq.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 || submitting) return;
            e.preventDefault();
            e.stopPropagation();
            startPieceDrag(e, r, c, projectedPiece);
          });
        }
        if (vc === 0) {
          const rankLabel = document.createElement("span");
          rankLabel.className = "coords rank";
          rankLabel.textContent = algebraic[1];
          sq.appendChild(rankLabel);
        }
        if (vr === 7) {
          const fileLabel = document.createElement("span");
          fileLabel.className = "coords file";
          fileLabel.textContent = algebraic[0];
          sq.appendChild(fileLabel);
        }
        sq.setAttribute("aria-label", algebraic);
        sq.onclick = () => {
          if (suppressNextClick) {
            suppressNextClick = false;
            return;
          }
          clickSquare(r, c, p);
        };
        $("board").appendChild(sq);
      }
    renderOnlineAnnotations(boardElement, white);
    animateOnlinePieces(previousPieces, last, animateOpponentMove);
  }
  function renderOnlineAnnotations(board, whiteView) {
    const old = board.querySelector(".online-annotation-overlay");
    if (old) old.remove();
    if (!boardArrows.length) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "online-annotation-overlay");
    svg.setAttribute("viewBox", "0 0 8 8");
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");
    marker.setAttribute("id", "onlineAnnotationArrowHead");
    marker.setAttribute("markerWidth", "5");
    marker.setAttribute("markerHeight", "5");
    marker.setAttribute("refX", "4");
    marker.setAttribute("refY", "2.5");
    marker.setAttribute("orient", "auto");
    marker.setAttribute("markerUnits", "strokeWidth");
    const head = document.createElementNS("http://www.w3.org/2000/svg", "path");
    head.setAttribute("d", "M0,0 L5,2.5 L0,5 Z");
    head.setAttribute("fill", "#8ab4f8");
    marker.appendChild(head);
    defs.appendChild(marker);
    svg.appendChild(defs);
    const point = (square) => {
      const file = square.charCodeAt(0) - 97,
        rank = Number(square[1]);
      return whiteView
        ? { x: file + 0.5, y: 8 - rank + 0.5 }
        : { x: 7 - file + 0.5, y: rank - 0.5 };
    };
    boardArrows.forEach((arrow) => {
      const a = point(arrow.from),
        b = point(arrow.to);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M" + a.x + "," + a.y + " L" + b.x + "," + b.y);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#8ab4f8");
      path.setAttribute("stroke-width", ".14");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("marker-end", "url(#onlineAnnotationArrowHead)");
      path.setAttribute("opacity", ".9");
      svg.appendChild(path);
    });
    board.appendChild(svg);
  }
  document.addEventListener("pointerup", (e) => {
    if (!boardAnnotationDrag) return;
    const drag = boardAnnotationDrag;
    boardAnnotationDrag = null;
    const target = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest(".sq[data-row][data-col]");
    if (!target) return;
    const r = Number(target.dataset.row),
      c = Number(target.dataset.col);
    const to = String.fromCharCode(97 + c) + (8 - r);
    if (to === drag.from) {
      const index = boardCircles.indexOf(drag.from);
      if (index >= 0) boardCircles.splice(index, 1);
      else boardCircles.push(drag.from);
    } else {
      const index = boardArrows.findIndex((a) => a.from === drag.from && a.to === to);
      if (index >= 0) boardArrows.splice(index, 1);
      else boardArrows.push({ from: drag.from, to });
    }
    renderBoard();
  });
  function chooseOnlinePromotion(color) {
    return new Promise((resolve) => {
      const modal = $("promotion"),
        choices = $("promotionChoices");
      choices.innerHTML = "";
      ["q", "r", "b", "n"].forEach((type) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute(
          "aria-label",
          "Promote to " + { q: "queen", r: "rook", b: "bishop", n: "knight" }[type]
        );
        const image = document.createElement("img");
        image.className = "promotion-piece";
        image.alt = "";
        image.src = pieceAsset(color, type);
        button.appendChild(image);
        button.addEventListener(
          "click",
          () => {
            modal.classList.add("hidden");
            resolve(type);
          },
          { once: true }
        );
        choices.appendChild(button);
      });
      modal.classList.remove("hidden");
    });
  }
  function validatePremoveSequence(candidate) {
    if (!game?.fen || typeof Chess !== "function")
      return {
        legal: false,
        reason: "Premove validation is unavailable. Reload the game and try again.",
      };
    const ownTurn = matchMeta.color === "white" ? "w" : "b";
    const fen = game.fen.split(" ");
    fen[1] = ownTurn;
    let chess;
    try {
      chess = new Chess(fen.join(" "));
    } catch {
      return { legal: false, reason: "Could not validate this premove position." };
    }
    const sequence = [...premoves, candidate];
    for (const queued of sequence) {
      const source = chess.get(queued.from);
      if (!source || source.color !== ownTurn)
        return { legal: false, reason: queued.from + " no longer contains one of your pieces." };
      let result = null;
      try {
        result = chess.move({
          from: queued.from,
          to: queued.to,
          ...(queued.promotion ? { promotion: queued.promotion } : {}),
        });
      } catch {
        result = null;
      }
      if (!result)
        return {
          legal: false,
          reason: queued.from + " to " + queued.to + " is not a legal move in the queued position.",
        };
      // Treat the opponent's reply as unknown. Re-check the next queued move
      // on the position after our previous move, with our turn restored.
      const nextFen = chess.fen().split(" ");
      nextFen[1] = ownTurn;
      nextFen[3] = "-";
      try {
        chess.load(nextFen.join(" "));
      } catch {
        return {
          legal: false,
          reason: "Could not validate the next move in this premove sequence.",
        };
      }
    }
    return { legal: true };
  }
  async function queueOnlinePremove(from, to, piece) {
    let promotion = null;
    const reachesBackRank =
      piece &&
      piece.toLowerCase() === "p" &&
      ((piece === piece.toUpperCase() && to.endsWith("8")) ||
        (piece === piece.toLowerCase() && to.endsWith("1")));
    if (reachesBackRank) {
      promotion = await chooseOnlinePromotion(piece === piece.toUpperCase() ? "w" : "b");
      if (!promotion) return;
    }
    // Queue optimistically. The opponent's reply changes the real position,
    // so legality is checked only when it becomes our turn.
    const candidate = { from, to, promotion };
    premoves.push(candidate);
    selected = null;
    notice("Premove " + premoves.length + " queued: " + from + " to " + to);
    renderBoard();
  }
  async function sendMove(fr, fc, tr, tc, promotion = null, fromPremove = false) {
    if (!game || game.status === "finished" || submitting || game.turn !== matchMeta.color)
      return false;
    const from = String.fromCharCode(97 + fc) + (8 - fr),
      to = String.fromCharCode(97 + tc) + (8 - tr);
    const choices = (game.legalMoves || []).filter(
      (m) => m.from === from && m.to === to && m.promotion
    );
    if (choices.length && !promotion) {
      promotion = await chooseOnlinePromotion(matchMeta.color === "white" ? "w" : "b");
      if (!promotion) return;
    }
    const previous = game;
    selected = null;
    if (!fromPremove) premoves = [];
    viewPly = null;
    submitting = true;
    let succeeded = false;
    try {
      const data = await request("/api/matches/" + activeMatch + "/move", {
        method: "POST",
        body: JSON.stringify({ from, to, promotion: promotion || "q" }),
      });
      game = data.game;
      succeeded = true;
      playLastMoveSound(previous, game);
      renderGame();
    } catch (e) {
      await refreshGame();
      if (e.message !== "Illegal move.") notice(e.message, true);
    } finally {
      submitting = false;
    }
    return succeeded;
  }
  async function clickSquare(r, c, p) {
    if (!game || game.status === "finished" || submitting) return;
    const projectedBoard = game.turn !== matchMeta.color ? projectedPremoveBoard() : null;
    const pieceAtSquare = projectedBoard?.[r]?.[c] ?? (projectedBoard ? null : p);
    const isMine =
      pieceAtSquare &&
      (matchMeta.color === "white"
        ? pieceAtSquare === pieceAtSquare.toUpperCase()
        : pieceAtSquare === pieceAtSquare.toLowerCase());
    if (isMine) {
      selected = selected && selected.r === r && selected.c === c ? null : { r, c };
      if (selected) playSound("select");
      renderBoard();
      return;
    }
    if (!selected) return;
    const from = { ...selected },
      fromSq = String.fromCharCode(97 + from.c) + (8 - from.r),
      toSq = String.fromCharCode(97 + c) + (8 - r);
    if (viewPly !== null && viewPly !== game.moves.length) {
      notice("Return to the latest move before queuing a premove.");
      return;
    }
    if (game.turn !== matchMeta.color) {
      const movingPiece = projectedBoard?.[from.r]?.[from.c] || null;
      await queueOnlinePremove(fromSq, toSq, movingPiece);
      return;
    }
    const legal = (game.legalMoves || []).some((m) => m.from === fromSq && m.to === toSq);
    if (!legal) {
      notice("That piece cannot move there.");
      return;
    }
    selected = null;
    await sendMove(from.r, from.c, r, c);
  }
  function startPieceDrag(e, r, c, p) {
    selected = { r, c };
    playSound("select");
    const ghost = document.createElement("img");
    ghost.className = "drag-ghost";
    ghost.src = pieceAsset(p === p.toUpperCase() ? "w" : "b", p);
    document.body.appendChild(ghost);
    dragState = { from: { r, c }, ghost, pointerId: e.pointerId };
    movePieceDrag(e);
    renderBoard();
    const move = (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      movePieceDrag(ev);
    };
    const up = async (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      const state = dragState;
      dragState = null;
      state.ghost.remove();
      suppressNextClick = true;
      const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".sq");
      if (!target) {
        suppressNextClick = false;
        renderBoard();
        return;
      }
      const tr = Number(target.dataset.row),
        tc = Number(target.dataset.col);
      if (!Number.isInteger(tr) || !Number.isInteger(tc)) {
        suppressNextClick = false;
        renderBoard();
        return;
      }
      if (tr === r && tc === c) {
        clickSquare(r, c, p);
        return;
      }
      const fromSq = String.fromCharCode(97 + c) + (8 - r),
        toSq = String.fromCharCode(97 + tc) + (8 - tr);
      if (viewPly !== null && viewPly !== game.moves.length) {
        notice("Return to the latest move before queuing a premove.");
        return;
      }
      if (game.turn !== matchMeta.color) {
        await queueOnlinePremove(fromSq, toSq, p);
        return;
      }
      const legal = (game.legalMoves || []).some((m) => m.from === fromSq && m.to === toSq);
      if (legal) await sendMove(r, c, tr, tc);
      else {
        selected = { r, c };
        notice("That piece cannot move there.");
        renderBoard();
      }
    };
    const cancel = () => {
      if (!dragState) return;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      dragState.ghost.remove();
      dragState = null;
      renderBoard();
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up, { once: true });
    document.addEventListener("pointercancel", cancel, { once: true });
  }
  function movePieceDrag(e) {
    if (dragState) {
      dragState.ghost.style.left = e.clientX + "px";
      dragState.ghost.style.top = e.clientY + "px";
    }
  }
  function fmt(ms) {
    ms = Math.max(0, Math.floor(ms / 1000));
    return String(Math.floor(ms / 60)).padStart(2, "0") + ":" + String(ms % 60).padStart(2, "0");
  }
  function renderGame(animateOpponentMove = false) {
    if (!game) return;
    renderBoard(animateOpponentMove);
    const mine = matchMeta.color,
      opp = mine === "white" ? "black" : "white",
      noClock = matchMeta.timeControl === "inf";
    $("myClock").classList.toggle("hidden", noClock);
    $("opponentClock").classList.toggle("hidden", noClock);
    if (!noClock) {
      $("myClock").textContent = fmt(game.clocks[mine]);
      $("opponentClock").textContent = fmt(game.clocks[opp]);
      $("myClock").classList.toggle("active", game.status === "active" && game.turn === mine);
      $("opponentClock").classList.toggle("active", game.status === "active" && game.turn === opp);
    }
    $("myTurn").textContent = game.status === "active" && game.turn === mine ? "TO MOVE" : "";
    $("opponentTurn").textContent = game.status === "active" && game.turn === opp ? "TO MOVE" : "";
    $("moveList").textContent =
      game.moves
        .map((m, i) => (i % 2 === 0 ? Math.floor(i / 2) + 1 + ". " : "") + m.san)
        .join("  ") || "No moves yet.";
    if (game.status === "finished") {
      if (gamePoll) {
        clearInterval(gamePoll);
        gamePoll = null;
      }
      const result =
        game.result === "draw" ? "Draw" : game.result === mine ? "You won" : "You lost";
      const reasonLabels = {
        flagged: "Flagged",
        timeout: "Flagged",
        resignation: "Resignation",
        checkmate: "Checkmate",
        stalemate: "Stalemate",
        inactive: "Opponent inactive for 15 minutes",
        "threefold repetition": "Threefold repetition",
        "insufficient material": "Insufficient material",
        draw: "Draw",
      };
      const winner = game.result === "white" ? "White" : game.result === "black" ? "Black" : "";
      const loser = game.result === "white" ? "Black" : game.result === "black" ? "White" : "";
      let detail = reasonLabels[game.reason] || game.reason || "Game finished";
      if (game.reason === "flagged" || game.reason === "timeout")
        detail = loser + " ran out of time";
      else if (game.reason === "resignation") detail = loser + " resigned";
      else if (game.reason === "checkmate") detail = "Checkmate";
      $("gameResult").textContent = result + " · " + detail;
      $("gameResult").classList.remove("hidden");
      $("resultSaved").textContent =
        matchMeta.rated === false
          ? "This unranked game will not affect ratings."
          : "This ranked game has been saved to your game library.";
      $("resultKicker").textContent = game.result === "draw" ? "Game drawn" : "Game over";
      $("resultTitle").textContent = game.result === "draw" ? "Draw" : winner + " wins";
      $("resultDetail").textContent = detail;
      $("resultOverlay").classList.remove("hidden");
      $("resignBtn").disabled = true;
      if (!$("gameResult").dataset.savedNotice) {
        $("gameResult").dataset.savedNotice = "1";
        loadLeaderboard();
        refreshUser();
      }
    } else {
      $("resultOverlay").classList.add("hidden");
      $("resignBtn").disabled = false;
    }
    const classical = !!game.isClassical,
      opponentTurn = game.turn !== matchMeta.color,
      claimable = classical && opponentTurn && game.status === "active",
      elapsed = Date.now() - (game.turnStartedAt || game.startedAt || Date.now()),
      remaining = Math.max(0, 900000 - elapsed);
    $("claimWinBtn").classList.toggle("hidden", !claimable);
    $("claimWinBtn").disabled = !claimable || remaining > 0;
    $("claimWinStatus").textContent = claimable
      ? remaining > 0
        ? "You can claim a win after " + fmt(remaining) + " of opponent inactivity."
        : "Your opponent has been inactive for 15 minutes. You can claim a win."
      : "";
  }
  async function processOnlinePremoves() {
    if (
      processingPremoves ||
      submitting ||
      gameRefreshBusy ||
      !activeMatch ||
      !game ||
      game.status !== "active" ||
      game.turn !== matchMeta.color ||
      !premoves.length
    )
      return;
    processingPremoves = true;
    try {
      while (
        premoves.length &&
        game?.status === "active" &&
        game.turn === matchMeta.color &&
        !submitting
      ) {
        const pending = premoves[0],
          piece = parseFen(game.fen || "")[8 - Number(pending.from[1])]?.[
            pending.from.charCodeAt(0) - 97
          ],
          ownPiece =
            piece &&
            (matchMeta.color === "white"
              ? piece === piece.toUpperCase()
              : piece === piece.toLowerCase()),
          legal = (game.legalMoves || []).some(
            (m) =>
              m.from === pending.from &&
              m.to === pending.to &&
              (!m.promotion || m.promotion === pending.promotion)
          );
        if (!ownPiece || !legal) {
          premoves = [];
          notice(
            "Premove sequence cancelled: " + pending.from + " to " + pending.to + " is illegal."
          );
          break;
        }
        premoves.shift();
        const fr = 8 - Number(pending.from[1]),
          fc = pending.from.charCodeAt(0) - 97,
          tr = 8 - Number(pending.to[1]),
          tc = pending.to.charCodeAt(0) - 97;
        const sent = await sendMove(fr, fc, tr, tc, pending.promotion || null, true);
        if (!sent) {
          premoves = [];
          break;
        }
        // A successful move hands the turn to the opponent. The next queued
        // move remains projected and waits for the next opponent reply.
      }
    } finally {
      processingPremoves = false;
      renderBoard();
    }
  }
  async function refreshGame() {
    if (!activeMatch || submitting || gameRefreshBusy || document.hidden) return;
    gameRefreshBusy = true;
    try {
      const data = await request("/api/matches/" + activeMatch + "/state"),
        previous = game,
        opponentAdvanced = !!(
          previous &&
          data.moves.length > previous.moves.length &&
          data.moves[data.moves.length - 1]?.color !== matchMeta.color
        );
      game = data;
      if (opponentAdvanced) viewPly = null;
      playLastMoveSound(previous, game);
      renderGame(opponentAdvanced);
    } catch (e) {
      notice(e.message, true);
    } finally {
      gameRefreshBusy = false;
    }
    await processOnlinePremoves();
  }
  async function refreshUser() {
    try {
      const d = await request("/api/auth/me");
      renderUser(d.user);
    } catch (e) {
      if (e.message.includes("HTTP 401")) renderUser(null);
      else
        notice(
          "Could not verify your session. Your account has not been signed out. " + e.message,
          true
        );
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (queued) pollQueue();
    if (activeMatch) refreshGame();
  });
  document.addEventListener("keydown", (e) => {
    if (
      !game ||
      $("gameView").classList.contains("hidden") ||
      e.target.matches("input,textarea,select,[contenteditable=true]")
    )
      return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    premoves = [];
    selected = null;
    const current = viewPly === null ? game.moves.length : viewPly;
    viewPly = Math.max(0, Math.min(game.moves.length, current + (e.key === "ArrowLeft" ? -1 : 1)));
    if (viewPly === game.moves.length) viewPly = null;
    renderGame();
  });
  $("resignBtn").onclick = async () => {
    if (!activeMatch || game?.status === "finished") return;
    if (!confirm("Resign this game?")) return;
    try {
      const d = await request("/api/matches/" + activeMatch + "/resign", {
        method: "POST",
        body: "{}",
      });
      game = d.game;
      renderGame();
    } catch (e) {
      notice(e.message, true);
    }
  };
  $("claimWinBtn").onclick = async () => {
    if (!activeMatch || game?.status === "finished") return;
    try {
      const d = await request("/api/matches/" + activeMatch + "/claim", {
        method: "POST",
        body: "{}",
      });
      game = d.game;
      renderGame();
    } catch (e) {
      notice(e.message, true);
      await refreshGame();
    }
  };
  $("resultBackBtn").onclick = () => $("backBtn").click();
  $("backBtn").onclick = () => {
    if (gamePoll) clearInterval(gamePoll);
    gamePoll = null;
    activeMatch = null;
    matchMeta = null;
    game = null;
    premoves = [];
    selected = null;
    viewPly = null;
    $("resultOverlay").classList.add("hidden");
    $("gameResult").classList.add("hidden");
    $("claimWinBtn").classList.add("hidden");
    $("claimWinStatus").textContent = "";
    document.querySelectorAll(".chessite-challenge-toast").forEach((toast) => toast.remove());
    $("gameView").classList.add("hidden");
    $("lobby").classList.remove("hidden");
    $("resignBtn").disabled = false;
    loadLeaderboard();
    refreshUser();
  };
  const requestedLeaderboard = new URLSearchParams(location.search).get("leaderboard");
  if (
    ["rapid", "blitz", "bullet", "ultrabullet", "classical", "puzzle", "puzzlebattle"].includes(
      requestedLeaderboard
    )
  )
    $("leaderboardCategory").value = requestedLeaderboard;
  (async () => {
    await loadLeaderboard();
    try {
      const data = await request("/api/auth/me");
      renderUser(data.user);
      await restorePuzzleBattle();
      const current = await request("/api/matches/current");
      if (current.match) await acceptMatch(current.match);
    } catch (e) {
      if (e.message.includes("HTTP 401")) renderUser(null);
      else {
        if (!user)
          notice(
            "Could not verify your session. Your account has not been signed out. " + e.message,
            true
          );
        else notice(e.message, true);
      }
    }
  })();
})();
