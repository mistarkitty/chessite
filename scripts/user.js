(() => {
  "use strict";
  const root = document.getElementById("profile");
  const username = new URLSearchParams(location.search).get("username");
  function flag(code) {
    code = (code || "").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return null;
    const img = document.createElement("img");
    img.className = "country";
    img.alt = code + " flag";
    img.title = code;
    img.src = "https://flagcdn.com/" + code.toLowerCase() + ".svg";
    img.onerror = () => {
      if (!img.dataset.fallback) {
        img.dataset.fallback = "1";
        img.src =
          "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.3.2/flags/4x3/" +
          code.toLowerCase() +
          ".svg";
        return;
      }
      const tag = document.createElement("span");
      tag.className = "country country-code";
      tag.textContent = code;
      tag.title = code + " country flag unavailable";
      img.replaceWith(tag);
    };
    return img;
  }
  if (!username) {
    root.textContent = "No username was provided.";
    return;
  }
  fetch("/api/users/" + encodeURIComponent(username))
    .then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not load profile.");
      return d;
    })
    .then((data) => {
      const u = data.user;
      document.title = "CHESSITE | " + u.username;
      root.innerHTML = "";
      const identity = document.createElement("div");
      identity.className = "identity";
      const avatar = u.avatar_data ? document.createElement("img") : document.createElement("div");
      avatar.className = "avatar";
      if (u.avatar_data) {
        avatar.src = u.avatar_data;
        avatar.alt = u.username + " profile picture";
        avatar.onerror = () => {
          const fallback = document.createElement("div");
          fallback.className = "avatar";
          fallback.textContent = (u.username || "?").slice(0, 1).toUpperCase();
          fallback.setAttribute("aria-label", fallback.textContent + " default avatar");
          avatar.replaceWith(fallback);
        };
      } else {
        avatar.textContent = (u.username || "?").slice(0, 1).toUpperCase();
      }
      identity.appendChild(avatar);
      const name = document.createElement("div");
      const title = document.createElement("div");
      title.className = "username";
      title.textContent = u.username;
      if (u.chess_title) {
        const badge = document.createElement("span");
        badge.className = "chess-title-badge";
        badge.textContent = u.chess_title;
        badge.title = "Chess title";
        title.prepend(badge);
      }
      if (u.custom_title) {
        const badge = document.createElement("span");
        badge.className = "custom-title-badge";
        badge.textContent = u.custom_title;
        badge.title = "Custom title";
        title.prepend(badge);
      }
      if (u.is_banned) {
        const banned = document.createElement("span");
        banned.textContent = " [BANNED]";
        banned.style.color = "#ff6666";
        banned.style.fontSize = "16px";
        banned.style.fontWeight = "800";
        title.appendChild(banned);
      }
      const flagNode = flag(u.country_code);
      if (flagNode) title.appendChild(flagNode);
      if (u.profile_flair) {
        const flair = document.createElement("span");
        flair.className = "profile-flair";
        if (/^piece:[wb][PNBRQK]$/.test(u.profile_flair)) {
          const img = document.createElement("img");
          img.src = "/assets/pieces/cburnett/" + u.profile_flair.slice(6) + ".svg";
          img.alt = "Profile flair";
          img.title = "Profile flair";
          flair.appendChild(img);
        } else if (u.profile_flair.startsWith("emoji:")) {
          flair.textContent = u.profile_flair.slice(6);
        } else if (u.profile_flair.startsWith("special:")) {
          const key = u.profile_flair.slice(8);
          const specialFlairs = {
            extraordinary: { asset: "/special_extraordinary.svg", title: "Extraordinary" },
            horrible: { asset: "/special_horrible.svg", title: "Horrible" },
            amazing: { asset: "/special_amazing.svg", title: "Amazing" },
            disastrous: { asset: "/special_disastrous.svg", title: "Disastrous" },
          };
          const special = specialFlairs[key];
          if (special) {
            const img = document.createElement("img");
            img.className = "classification-flair-svg";
            img.src = special.asset;
            img.alt = special.title;
            img.title = special.title;
            flair.appendChild(img);
          }
        } else if (u.profile_flair.startsWith("move:")) {
          const key = u.profile_flair.slice(5);
          const symbols = {
            brilliant: "!!",
            great: "!",
            best: "★",
            forced: "➜",
            good: "✓",
            book: "B",
            inaccuracy: "?!",
            mistake: "?",
            miss: "×",
            blunder: "??",
          };
          if (symbols[key]) {
            const img = document.createElement("img");
            img.className = "classification-flair-svg";
            img.src = "/" + key + ".svg";
            img.alt = key.charAt(0).toUpperCase() + key.slice(1);
            img.title = img.alt;
            flair.appendChild(img);
          }
        }
        if (flair.childNodes.length || flair.textContent) title.appendChild(flair);
      }
      name.append(title);
      identity.appendChild(name);
      const challengeButton = document.createElement("button");
      challengeButton.type = "button";
      challengeButton.textContent = "Challenge";
      challengeButton.style.cssText =
        "display:block;margin-top:10px;padding:8px 13px;background:#8ab4f8;color:#17191d;border:0;cursor:pointer;font-weight:700";
      challengeButton.addEventListener("click", async () => {
        challengeButton.disabled = true;
        try {
          const response = await fetch("/api/challenges", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ username: u.username, timeControl: "5+0" }),
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "Challenge failed.");
          challengeButton.textContent = "Challenge sent";
        } catch (error) {
          challengeButton.textContent = error.message;
          challengeButton.disabled = false;
        }
      });
      fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
        .then(async (response) => (response.ok ? response.json() : null))
        .then((auth) => {
          if (auth?.user?.username && auth.user.username.toLowerCase() !== u.username.toLowerCase())
            name.appendChild(challengeButton);
        })
        .catch(() => {});
      const rating = document.createElement("div");
      rating.className = "rating";
      rating.textContent = u.blitz_rating ?? 1000;
      identity.appendChild(rating);
      root.appendChild(identity);
      const stats = document.createElement("div");
      stats.className = "stats";
      stats.textContent = "Wins " + u.wins + " · Losses " + u.losses + " · Draws " + u.draws;
      root.appendChild(stats);
      if (u.profile_description) {
        const description = document.createElement("div");
        description.className = "description";
        description.textContent = u.profile_description;
        root.appendChild(description);
      }
      const appearance = document.createElement("section");
      appearance.className = "profile-appearance";
      const appearanceTitle = document.createElement("h2");
      appearanceTitle.textContent = "Board & Pieces";
      appearance.appendChild(appearanceTitle);
      const styleNames = {
        default: "Default",
        chessnut: "Chessnut",
        fantasy: "Fantasy",
        pixel: "Pixel",
        governor: "Governor",
        celtic: "Celtic",
        kosal: "Kosal",
      };
      const boardNames = {
        default: "Default",
        brown: "Brown",
        green: "Green",
        blackwhite: "Black & White",
        red: "Red",
        dark: "Dark",
        light: "Light",
        darkbrown: "Dark Brown",
        monochrome: "Monochrome",
        holidays: "Holidays",
      };
      const activePieceStyle = styleNames[u.piece_style] ? u.piece_style : "default";
      const activeBoardStyle = boardNames[u.board_style] ? u.board_style : "default";
      const appearanceGrid = document.createElement("div");
      appearanceGrid.className = "profile-appearance-grid";
      const pieceCard = document.createElement("div");
      pieceCard.className = "profile-style-card";
      const pieceLabel = document.createElement("strong");
      pieceLabel.textContent = "Piece style";
      const pieceName = document.createElement("div");
      pieceName.className = "profile-style-name";
      pieceName.textContent = styleNames[activePieceStyle];
      const piecePreview = document.createElement("div");
      piecePreview.className = "profile-piece-preview";
      for (const color of ["w", "b"])
        for (const piece of ["K", "Q", "R", "B", "N", "P"]) {
          const img = document.createElement("img");
          img.src =
            "/assets/pieces/" +
            (activePieceStyle === "default" ? "cburnett" : activePieceStyle) +
            "/" +
            color +
            piece +
            ".svg";
          img.alt = (color === "w" ? "White " : "Black ") + piece;
          piecePreview.appendChild(img);
        }
      pieceCard.append(pieceLabel, pieceName, piecePreview);
      const boardCard = document.createElement("div");
      boardCard.className = "profile-style-card";
      const boardLabel = document.createElement("strong");
      boardLabel.textContent = "Board style";
      const boardName = document.createElement("div");
      boardName.className = "profile-style-name";
      boardName.textContent = boardNames[activeBoardStyle];
      const boardPreview = document.createElement("div");
      boardPreview.className = "profile-board-preview";
      const boardColors = {
        default: ["#e3e7ef", "#7185a5"],
        brown: ["#f0d9b5", "#b58863"],
        green: ["#eeeed2", "#769656"],
        blackwhite: ["#ffffff", "#000000"],
        red: ["#f0d0d0", "#b65d5d"],
        dark: ["#242424", "#000000"],
        light: ["#ffffff", "#bdbdbd"],
        darkbrown: ["#9b704c", "#513522"],
        monochrome: ["#b8b8b8", "#333333"],
        holidays: ["#d9f2c2", "#c8323e"],
      };
      for (let i = 0; i < 64; i++) {
        const square = document.createElement("span");
        square.style.background = boardColors[activeBoardStyle][(Math.floor(i / 8) + (i % 8)) % 2];
        boardPreview.appendChild(square);
      }
      boardCard.append(boardLabel, boardName, boardPreview);
      appearanceGrid.append(pieceCard, boardCard);
      appearance.appendChild(appearanceGrid);
      root.appendChild(appearance);
      const ratings = document.createElement("div");
      ratings.className = "ratings";
      for (const [label, value] of [
        ["Rapid", u.rapid_rating],
        ["Blitz", u.blitz_rating],
        ["Bullet", u.bullet_rating],
        ["Ultrabullet", u.ultrabullet_rating],
        ["Classical", u.classical_rating],
        ["Puzzle", u.puzzle_rating],
        ["Puzzle Battle", u.puzzle_battle_rating],
      ]) {
        const box = document.createElement("div");
        box.className = "rating-box";
        const l = document.createElement("div");
        l.className = "muted";
        l.textContent = label;
        const v = document.createElement("strong");
        v.textContent = value ?? 1000;
        box.append(l, v);
        ratings.appendChild(box);
      }
      const ratingHistory = document.createElement("section");
      ratingHistory.className = "rating-history";
      const historyHeading = document.createElement("h2");
      historyHeading.textContent = "Rating history";
      const historyControls = document.createElement("div");
      historyControls.className = "rating-history-controls";
      const categorySelect = document.createElement("select");
      categorySelect.setAttribute("aria-label", "Rating time control");
      for (const [value, label] of [
        ["classical", "Classical"],
        ["rapid", "Rapid"],
        ["blitz", "Blitz"],
        ["bullet", "Bullet"],
        ["ultrabullet", "Ultrabullet"],
      ]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        categorySelect.appendChild(option);
      }
      const periodSelect = document.createElement("select");
      periodSelect.setAttribute("aria-label", "Rating history period");
      for (const [value, label] of [
        ["all", "All Time"],
        ["1y", "1 Year"],
        ["6m", "6 Months"],
        ["3m", "3 Months"],
        ["1m", "1 Month"],
        ["1w", "1 Week"],
      ]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        periodSelect.appendChild(option);
      }
      historyControls.append(categorySelect, periodSelect);
      const historyStatus = document.createElement("div");
      historyStatus.className = "rating-history-status";
      historyStatus.textContent = "Loading documented rating history…";
      const chartWrap = document.createElement("div");
      chartWrap.className = "rating-chart-wrap";
      const chart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chart.setAttribute("viewBox", "0 0 900 320");
      chart.setAttribute("role", "img");
      chart.setAttribute("aria-label", "Player rating history graph");
      chartWrap.appendChild(chart);
      const tooltip = document.createElement("div");
      tooltip.className = "rating-chart-tooltip";
      tooltip.setAttribute("aria-live", "polite");
      ratingHistory.append(historyHeading, historyControls, historyStatus, chartWrap, tooltip);
      root.appendChild(ratingHistory);
      const drawHistory = async () => {
        historyStatus.textContent = "Loading…";
        chart.replaceChildren();
        tooltip.textContent = "";
        try {
          const response = await fetch(
            "/api/users/" +
              encodeURIComponent(u.username) +
              "/rating-history?category=" +
              encodeURIComponent(categorySelect.value) +
              "&period=" +
              encodeURIComponent(periodSelect.value),
            { cache: "no-store" }
          );
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || "Could not load rating history.");
          const points = Array.isArray(payload.points) ? payload.points : [];
          if (!points.length) {
            historyStatus.textContent =
              "No documented " +
              categorySelect.options[categorySelect.selectedIndex].text +
              " rating points for this period.";
            return;
          }
          historyStatus.textContent =
            points.length + " documented rating point" + (points.length === 1 ? "" : "s");
          const W = 900,
            H = 320,
            L = 62,
            R = 24,
            T = 22,
            B = 48;
          const values = points.map((p) => Number(p.rating)).filter(Number.isFinite);
          const min = Math.floor((Math.min(...values) - 30) / 50) * 50,
            max = Math.ceil((Math.max(...values) + 30) / 50) * 50 || min + 50;
          const lo = min === max ? min - 50 : min,
            hi = min === max ? max + 50 : max;
          const times = points.map((p) => Number(p.recorded_at));
          const t0 = Math.min(...times),
            t1 = Math.max(...times);
          const x = (i) =>
            L + (t1 === t0 ? (W - L - R) / 2 : (times[i] - t0) / (t1 - t0)) * (W - L - R);
          const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
          const ns = "http://www.w3.org/2000/svg";
          const add = (tag, attrs) => {
            const el = document.createElementNS(ns, tag);
            for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
            chart.appendChild(el);
            return el;
          };
          for (let tick = 0; tick <= 4; tick++) {
            const val = lo + ((hi - lo) * tick) / 4,
              yy = y(val);
            add("line", { x1: L, y1: yy, x2: W - R, y2: yy, class: "rating-gridline" });
            const label = add("text", {
              x: L - 10,
              y: yy + 4,
              "text-anchor": "end",
              class: "rating-axis-label",
            });
            label.textContent = Math.round(val);
          }
          add("line", { x1: L, y1: H - B, x2: W - R, y2: H - B, class: "rating-axis" });
          if (points.length > 1)
            add("polyline", {
              points: points.map((p, i) => x(i) + "," + y(Number(p.rating))).join(" "),
              class: "rating-line",
            });
          points.forEach((p, i) => {
            const date = new Date(Number(p.recorded_at));
            const circle = add("circle", {
              cx: x(i),
              cy: y(Number(p.rating)),
              r: points.length > 180 ? 3.2 : 5,
              class: "rating-point",
              tabindex: 0,
              role: "img",
              "aria-label": Number(p.rating) + " Elo, " + date.toLocaleString(),
            });
            const show = () => {
              tooltip.textContent = Number(p.rating) + " Elo · " + date.toLocaleString();
            };
            circle.addEventListener("mouseenter", show);
            circle.addEventListener("focus", show);
            circle.addEventListener("mouseleave", () => (tooltip.textContent = ""));
            circle.addEventListener("blur", () => (tooltip.textContent = ""));
            circle.appendChild(document.createElementNS(ns, "title")).textContent =
              Number(p.rating) + " Elo · " + date.toLocaleString();
          });
          const first = add("text", { x: L, y: H - 14, class: "rating-axis-label" });
          first.textContent = new Date(t0).toLocaleDateString();
          const last = add("text", {
            x: W - R,
            y: H - 14,
            "text-anchor": "end",
            class: "rating-axis-label",
          });
          last.textContent = new Date(t1).toLocaleDateString();
        } catch (error) {
          historyStatus.textContent = error.message;
        }
      };
      categorySelect.addEventListener("change", drawHistory);
      periodSelect.addEventListener("change", drawHistory);
      drawHistory();
      root.appendChild(ratings);
      const gamesTitle = document.createElement("h2");
      gamesTitle.textContent = "Published games";
      gamesTitle.style.margin = "28px 0 0";
      root.appendChild(gamesTitle);
      const games = document.createElement("div");
      games.className = "games";
      if (!data.games?.length) {
        const empty = document.createElement("div");
        empty.className = "empty";
        empty.textContent = "No published games yet.";
        games.appendChild(empty);
      } else {
        for (const game of data.games) {
          const link = document.createElement("a");
          link.className = "game";
          link.href = "/game.html?id=" + encodeURIComponent(game.id);
          const info = document.createElement("div");
          const gameName = document.createElement("div");
          gameName.className = "game-title";
          gameName.textContent =
            game.name || (game.white || "White") + " vs " + (game.black || "Black");
          const meta = document.createElement("div");
          meta.className = "game-meta";
          const date = game.createdAt ? new Date(game.createdAt).toLocaleDateString() : "";
          meta.textContent = [date, game.moves + " moves", game.timeControl || ""]
            .filter(Boolean)
            .join(" · ");
          info.append(gameName, meta);
          const result = document.createElement("strong");
          result.textContent = game.result;
          link.append(info, result);
          games.appendChild(link);
        }
      }
      root.appendChild(games);
      return data;
    })
    .then(async (data) => {
      const u = data.user;
      try {
        const session = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!session.ok) return;
        const auth = await session.json();
        if (auth.user?.username?.toLowerCase() !== "mistarkitty") return;
        const ratingPanel = document.createElement("section");
        ratingPanel.style.cssText =
          "margin:18px 0;padding:14px;border:1px solid #4a4d55;background:#222427";
        const ratingHeading = document.createElement("h3");
        ratingHeading.textContent = "Adjust player ratings";
        const ratingCategory = document.createElement("select");
        ratingCategory.style.cssText =
          "display:block;width:100%;margin:8px 0;padding:9px;background:#17191d;color:#fff;border:1px solid #555";
        for (const [value, label] of [
          ["rapid", "Rapid"],
          ["blitz", "Blitz"],
          ["bullet", "Bullet"],
          ["ultrabullet", "Ultrabullet"],
          ["classical", "Classical"],
          ["puzzle", "Puzzle Elo"],
          ["puzzlebattle", "Puzzle Battle"],
        ]) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = label;
          ratingCategory.appendChild(option);
        }
        const ratingValue = document.createElement("input");
        ratingValue.type = "number";
        ratingValue.min = "0";
        ratingValue.max = "10000";
        ratingValue.step = "1";
        const ratingColumns = {
          rapid: "rapid_rating",
          blitz: "blitz_rating",
          bullet: "bullet_rating",
          ultrabullet: "ultrabullet_rating",
          classical: "classical_rating",
          puzzle: "puzzle_rating",
          puzzlebattle: "puzzle_battle_rating",
        };
        ratingValue.value = String(u[ratingColumns[ratingCategory.value]] ?? 1000);
        ratingValue.style.cssText = ratingCategory.style.cssText;
        ratingCategory.addEventListener("change", () => {
          ratingValue.value = String(u[ratingColumns[ratingCategory.value]] ?? 1000);
        });
        const saveRating = document.createElement("button");
        saveRating.type = "button";
        saveRating.textContent = "Save rating";
        saveRating.style.cssText =
          "padding:9px 14px;background:#8ab4f8;color:#17191d;border:0;font-weight:700;cursor:pointer";
        const ratingStatus = document.createElement("div");
        ratingStatus.className = "muted";
        ratingStatus.style.marginTop = "8px";
        saveRating.addEventListener("click", async () => {
          saveRating.disabled = true;
          try {
            const response = await fetch("/api/admin/user-ratings", {
              method: "PUT",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                username: u.username,
                category: ratingCategory.value,
                rating: Number(ratingValue.value),
              }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Could not update rating.");
            ratingStatus.textContent = result.category + " rating set to " + result.rating + ".";
            location.reload();
          } catch (error) {
            ratingStatus.textContent = error.message;
            saveRating.disabled = false;
          }
        });
        ratingPanel.append(ratingHeading, ratingCategory, ratingValue, saveRating, ratingStatus);
        root.appendChild(ratingPanel);
        const response = await fetch(
          "/api/admin/user-games?username=" + encodeURIComponent(username),
          { credentials: "same-origin", cache: "no-store" }
        );
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Could not load player games.");
        const section = document.createElement("section");
        section.style.marginTop = "30px";
        const heading = document.createElement("h2");
        heading.textContent = "Admin: All player games";
        section.appendChild(heading);
        const note = document.createElement("div");
        note.className = "muted";
        note.textContent = "Includes automatically saved ranked games and published games.";
        section.appendChild(note);
        const moderation = document.createElement("div");
        moderation.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin:14px 0";
        const moderationStatus = document.createElement("div");
        moderationStatus.className = "muted";
        moderationStatus.style.width = "100%";
        moderationStatus.textContent = payload.is_banned
          ? "Banned" + (payload.ban_reason ? " · " + payload.ban_reason : "")
          : "Account is active.";
        const ban = document.createElement("button");
        ban.type = "button";
        ban.textContent = payload.is_banned ? "Unban account" : "Ban account";
        ban.style.cssText =
          "background:#292b2f;color:#ededed;border:1px solid #555;padding:9px 13px;cursor:pointer";
        ban.addEventListener("click", async () => {
          try {
            ban.disabled = true;
            const response = await fetch(
              payload.is_banned ? "/api/admin/unban" : "/api/admin/ban",
              {
                method: "POST",
                credentials: "same-origin",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(
                  payload.is_banned
                    ? { username }
                    : { username, reason: prompt("Reason for ban (optional):") || "" }
                ),
              }
            );
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Moderation action failed.");
            location.reload();
          } catch (error) {
            moderationStatus.textContent = error.message;
            ban.disabled = false;
          }
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Delete account permanently";
        remove.style.cssText =
          "background:#4a2024;color:#fff;border:1px solid #814047;padding:9px 13px;cursor:pointer";
        remove.addEventListener("click", async () => {
          if (
            !confirm(
              "PERMANENTLY delete " +
                username +
                "'s account, profile, games, and login sessions? This cannot be undone."
            )
          )
            return;
          if (prompt("Type DELETE to confirm account deletion:") !== "DELETE") return;
          try {
            remove.disabled = true;
            const response = await fetch("/api/admin/delete-user", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ username }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Account deletion failed.");
            location.href = "/online.html";
          } catch (error) {
            moderationStatus.textContent = error.message;
            remove.disabled = false;
          }
        });
        moderation.append(moderationStatus, ban, remove);
        section.appendChild(moderation);
        const titlePanel = document.createElement("div");
        titlePanel.style.cssText =
          "margin:18px 0;padding:14px;border:1px solid #4a4d55;background:#222427";
        const titleHeading = document.createElement("h3");
        titleHeading.textContent = "Assign player titles";
        const titleNote = document.createElement("p");
        titleNote.className = "muted";
        titleNote.textContent =
          "Official chess title and custom blue title are independent. Leave either blank to remove it.";
        const titleUser = document.createElement("input");
        titleUser.value = u.username;
        titleUser.placeholder = "Username";
        titleUser.maxLength = 20;
        titleUser.style.cssText =
          "display:block;width:100%;margin:8px 0;padding:9px;background:#17191d;color:#fff;border:1px solid #555";
        const official = document.createElement("select");
        official.style.cssText = titleUser.style.cssText;
        for (const value of ["", "GM", "WGM", "IM", "WIM", "FM", "WFM", "CM", "WCM"]) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = value || "No official title";
          official.appendChild(option);
        }
        official.value = u.chess_title || "";
        const custom = document.createElement("input");
        custom.value = u.custom_title || "";
        custom.placeholder = "Custom blue title (anything you want)";
        custom.maxLength = 24;
        custom.style.cssText = titleUser.style.cssText;
        const saveTitles = document.createElement("button");
        saveTitles.type = "button";
        saveTitles.textContent = "Save titles";
        saveTitles.style.cssText =
          "padding:9px 14px;background:#8ab4f8;color:#17191d;border:0;font-weight:700;cursor:pointer";
        const titleStatus = document.createElement("div");
        titleStatus.className = "muted";
        titleStatus.style.marginTop = "8px";
        saveTitles.addEventListener("click", async () => {
          saveTitles.disabled = true;
          try {
            const response = await fetch("/api/admin/user-titles", {
              method: "PUT",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                username: titleUser.value.trim(),
                chessTitle: official.value,
                customTitle: custom.value.trim(),
              }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || "Could not save titles.");
            titleStatus.textContent = "Titles saved for " + result.username + ".";
            location.reload();
          } catch (error) {
            titleStatus.textContent = error.message;
            saveTitles.disabled = false;
          }
        });
        titlePanel.append(
          titleHeading,
          titleNote,
          titleUser,
          official,
          custom,
          saveTitles,
          titleStatus
        );
        section.appendChild(titlePanel);
        const list = document.createElement("div");
        list.className = "games";
        if (!payload.games?.length) {
          const empty = document.createElement("div");
          empty.className = "empty";
          empty.textContent = "No server-saved games found.";
          list.appendChild(empty);
        }
        for (const game of payload.games || []) {
          const item = document.createElement("div");
          item.className = "game";
          item.style.display = "block";
          const title = document.createElement("div");
          title.className = "game-title";
          title.textContent =
            game.name || (game.white || "White") + " vs " + (game.black || "Black");
          const meta = document.createElement("div");
          meta.className = "game-meta";
          meta.textContent = [
            game.source,
            game.createdAt ? new Date(game.createdAt).toLocaleString() : "",
            game.result || "*",
            Array.isArray(game.moves) ? game.moves.length + " plies" : "",
            game.timeControl || "",
          ]
            .filter(Boolean)
            .join(" · ");
          const open = document.createElement("a");
          open.href =
            "/?adminGame=" +
            encodeURIComponent(game.id) +
            "&username=" +
            encodeURIComponent(username);
          open.className = "game";
          open.style.display = "inline-flex";
          open.style.marginTop = "10px";
          open.textContent = "Open game →";
          item.append(title, meta, open);
          list.appendChild(item);
        }
        section.appendChild(list);
        root.appendChild(section);
      } catch (error) {
        const msg = document.createElement("div");
        msg.className = "status";
        msg.textContent = "Admin game view: " + error.message;
        root.appendChild(msg);
      }
    })
    .catch((e) => {
      root.innerHTML = "";
      const msg = document.createElement("div");
      msg.className = "status";
      msg.textContent = e.message;
      root.appendChild(msg);
    });
})();
