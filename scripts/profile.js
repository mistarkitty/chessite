(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let authMode = "login",
    user = null;
  const pieceNames = ["P", "N", "B", "R", "Q", "K"];
  function siteTheme() {
    const saved = localStorage.getItem("chessite-site-theme") || "classic";
    return [
      "classic",
      "red",
      "green",
      "pink",
      "purple",
      "ocean",
      "sunset",
      "midnight",
      "dynamic",
    ].includes(saved)
      ? saved
      : "classic";
  }
  function applySiteTheme(theme) {
    document.documentElement.dataset.siteTheme = theme;
  }
  function pieceStyle() {
    const style = localStorage.getItem("chessite-piece-style") || "default";
    return ["default", "chessnut", "fantasy", "pixel", "governor", "celtic", "kosal"].includes(
      style
    )
      ? style
      : "default";
  }
  function movementStyle() {
    const v = localStorage.getItem("chessite-piece-movement") || "medium";
    return ["none", "slow", "medium", "fast"].includes(v) ? v : "medium";
  }
  function boardStyle() {
    const style = localStorage.getItem("chessite-board-style") || "default";
    return [
      "default",
      "brown",
      "green",
      "blackwhite",
      "red",
      "dark",
      "light",
      "darkbrown",
      "monochrome",
      "holidays",
    ].includes(style)
      ? style
      : "default";
  }
  function boardColors(style) {
    return (
      {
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
      }[style] || ["#e3e7ef", "#7185a5"]
    );
  }
  function applyBoardStyle(style) {
    const c = boardColors(style);
    document.documentElement.style.setProperty("--board-light", c[0]);
    document.documentElement.style.setProperty("--board-dark", c[1]);
    document.documentElement.dataset.boardStyle = style;
  }
  function renderAppearance() {
    const ps = pieceStyle(),
      bs = boardStyle();
    $("siteTheme").value = siteTheme();
    applySiteTheme(siteTheme());
    $("pieceStyle").value = ps;
    $("boardStyle").value = bs;
    $("pieceMovement").value = movementStyle();
    $("kingRattling").checked = localStorage.getItem("chessite-king-rattling") === "true";
    const preview = $("piecePreview");
    preview.innerHTML = "";
    for (const color of ["w", "b"])
      for (const piece of pieceNames) {
        const img = document.createElement("img");
        img.src =
          "/assets/pieces/" + (ps === "default" ? "cburnett" : ps) + "/" + color + piece + ".svg";
        img.alt =
          (color === "w" ? "White " : "Black ") +
          { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" }[piece];
        preview.appendChild(img);
      }
    const board = $("boardPreview");
    board.innerHTML = "";
    for (let i = 0; i < 64; i++) board.appendChild(document.createElement("span"));
    applyBoardStyle(bs);
  }
  $("siteTheme").addEventListener("change", () => {
    const theme = $("siteTheme").value;
    localStorage.setItem("chessite-site-theme", theme);
    applySiteTheme(theme);
    saveAppearance();
  });
  async function saveAppearance() {
    if (!user) return;
    try {
      await request("/api/profile/appearance", {
        method: "PUT",
        body: JSON.stringify({
          pieceStyle: pieceStyle(),
          boardStyle: boardStyle(),
          siteTheme: siteTheme(),
        }),
      });
    } catch (error) {
      notice("Could not sync appearance settings: " + error.message, true);
    }
  }
  $("pieceStyle").addEventListener("change", () => {
    localStorage.setItem("chessite-piece-style", $("pieceStyle").value);
    renderAppearance();
    saveAppearance();
  });
  $("boardStyle").addEventListener("change", () => {
    localStorage.setItem("chessite-board-style", $("boardStyle").value);
    renderAppearance();
    saveAppearance();
  });
  $("pieceMovement").addEventListener("change", () => {
    localStorage.setItem("chessite-piece-movement", $("pieceMovement").value);
  });
  $("kingRattling").addEventListener("change", () => {
    localStorage.setItem("chessite-king-rattling", $("kingRattling").checked ? "true" : "false");
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "chessite-piece-style" || e.key === "chessite-board-style") renderAppearance();
  });
  renderAppearance();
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
  function renderUser(u) {
    user = u;
    if (u) {
      const savedPieceStyle = pieceStyle();
      const savedBoardStyle = boardStyle();
      localStorage.setItem("chessite-piece-style", u.piece_style || savedPieceStyle);
      localStorage.setItem("chessite-board-style", u.board_style || savedBoardStyle);
      localStorage.setItem(
        "chessite-site-theme",
        u.site_theme || localStorage.getItem("chessite-site-theme") || "classic"
      );
      renderAppearance();
      if (!u.piece_style || !u.board_style || !u.site_theme) saveAppearance();
    }
    $("authView").classList.toggle("hidden", !!u);
    $("signedIn").classList.toggle("hidden", !u);
    if (!u) {
      notice("Sign in or create an account.");
      return;
    }
    $("deleteAccountSection").classList.toggle(
      "hidden",
      u.username.toLowerCase() !== "mistarkitty"
    );
    $("profileName").textContent = u.username;
    $("profileDescription").value = u.profile_description || "";
    $("profileCountry").value =
      u.country_code || localStorage.getItem("chessite-country-code") || "";
    $("profileFlair").value = u.profile_flair || "";
    renderFlairPreview();
    if (u.country_code) localStorage.setItem("chessite-country-code", u.country_code.toLowerCase());
    const publicUrl = new URL("/user.html", location.origin);
    publicUrl.searchParams.set("username", u.username);
    $("publicProfileLink").href = publicUrl.href;
    $("copyProfileLink").onclick = async () => {
      try {
        await navigator.clipboard.writeText(publicUrl.href);
        notice("Profile link copied.");
      } catch {
        notice(publicUrl.href);
      }
    };
    setAvatar(u.avatar_data);
    $("profileRating").textContent = u.blitz_rating ?? u.rating;
    $("profileStats").textContent = "W " + u.wins + " · L " + u.losses + " · D " + u.draws;
    $("eloStats").textContent =
      "Rapid " +
      (u.rapid_rating ?? 1000) +
      " · Blitz " +
      (u.blitz_rating ?? 1000) +
      " · Bullet " +
      (u.bullet_rating ?? 1000) +
      " · Ultrabullet " +
      (u.ultrabullet_rating ?? 1000) +
      " · Classical " +
      (u.classical_rating ?? 1000) +
      " · Puzzle " +
      (u.puzzle_rating ?? 1000) +
      " · Puzzle Battle " +
      (u.puzzle_battle_rating ?? 1000);
    notice("Signed in.");
  }
  const flairSymbols = {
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
  const specialFlairs = {
    extraordinary: { asset: "/special_extraordinary.svg", title: "Extraordinary" },
    horrible: { asset: "/special_horrible.svg", title: "Horrible" },
    amazing: { asset: "/special_amazing.svg", title: "Amazing" },
    disastrous: { asset: "/special_disastrous.svg", title: "Disastrous" },
  };
  function renderFlairPreview() {
    const value = $("profileFlair").value,
      preview = $("profileFlairPreview");
    preview.innerHTML = "";
    if (!value) {
      preview.textContent = "No flair selected";
      return;
    }
    if (value.startsWith("piece:")) {
      const img = document.createElement("img");
      img.src = "/assets/pieces/cburnett/" + value.slice(6) + ".svg";
      img.alt = "Selected chess piece flair";
      preview.appendChild(img);
    } else if (value.startsWith("emoji:")) {
      preview.textContent = value.slice(6);
    } else if (value.startsWith("special:")) {
      const key = value.slice(8);
      const flair = specialFlairs[key];
      if (flair) {
        const badge = document.createElement("img");
        badge.className = "classification-flair-svg";
        badge.src = flair.asset;
        badge.alt = flair.title;
        badge.title = flair.title;
        preview.appendChild(badge);
      }
    } else if (value.startsWith("move:")) {
      const key = value.slice(5);
      if (flairSymbols[key]) {
        const badge = document.createElement("img");
        badge.className = "classification-flair-svg";
        badge.src = "/" + key + ".svg";
        badge.alt = key.charAt(0).toUpperCase() + key.slice(1);
        badge.title = badge.alt;
        preview.appendChild(badge);
      }
    }
  }
  $("profileFlair").addEventListener("change", renderFlairPreview);
  $("savePublicDetails").onclick = async () => {
    const description = $("profileDescription").value.trim(),
      countryCode = $("profileCountry").value.trim().toUpperCase();
    if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) {
      notice("Enter a valid two-letter country code, or leave it blank.", true);
      return;
    }
    try {
      const data = await request("/api/profile/details", {
        method: "PUT",
        body: JSON.stringify({ description, countryCode, flair: $("profileFlair").value }),
      });
      user.profile_description = data.profile_description;
      user.country_code = data.country_code;
      user.profile_flair = data.profile_flair || "";
      $("profileCountry").value = data.country_code || "";
      if (data.country_code)
        localStorage.setItem("chessite-country-code", data.country_code.toLowerCase());
      else localStorage.removeItem("chessite-country-code");
      notice("Public profile updated.");
    } catch (e) {
      notice(e.message, true);
    }
  };
  function setAvatar(src) {
    const box = $("avatarPreview");
    box.style.backgroundImage = src ? 'url("' + src + '")' : "none";
    box.textContent = src ? "" : (user?.username || "?").slice(0, 1).toUpperCase();
    $("removeAvatar").disabled = !src;
  }
  async function saveAvatar(avatar) {
    notice("Saving profile picture…");
    try {
      const data = await request("/api/profile/avatar", {
        method: "PUT",
        body: JSON.stringify({ avatar }),
      });
      if (!data.ok) throw new Error("The server did not confirm the avatar upload.");
      user.avatar_data = data.avatar_data || null;
      setAvatar(user.avatar_data);
      notice(avatar ? "Profile picture updated." : "Profile picture removed.");
      return true;
    } catch (e) {
      notice("Avatar upload failed: " + e.message, true);
      console.error("Chessite avatar upload failed:", e);
      return false;
    }
  }
  $("avatarFile").addEventListener("click", (event) => {
    event.target.value = "";
  });
  $("avatarFile").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    notice("Image selected. Preparing upload…");
    const uploadButton = $("removeAvatar");
    uploadButton.disabled = true;
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error("Choose a PNG, JPEG, or WebP image.");
      if (typeof createImageBitmap !== "function")
        throw new Error("This browser cannot process the selected image. Try another browser.");
      const bitmap = await createImageBitmap(file),
        size = 128,
        canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not prepare the image.");
      const crop = Math.min(bitmap.width, bitmap.height),
        sx = (bitmap.width - crop) / 2,
        sy = (bitmap.height - crop) / 2;
      ctx.drawImage(bitmap, sx, sy, crop, crop, 0, 0, size, size);
      bitmap.close();
      const data = canvas.toDataURL("image/jpeg", 0.82);
      if (data.length > 24000)
        throw new Error("That image is too large. Choose a simpler picture.");
      notice("Uploading profile picture…");
      await saveAvatar(data);
    } catch (e) {
      notice(e.message || "Could not process that image.", true);
      console.error("Chessite avatar selection failed:", e);
    } finally {
      uploadButton.disabled = !!user?.avatar_data;
    }
  });
  $("removeAvatar").onclick = () => saveAvatar(null);
  function setMode(mode) {
    authMode = mode;
    $("loginTab").classList.toggle("active", mode === "login");
    $("registerTab").classList.toggle("active", mode === "register");
    $("authSubmit").textContent = mode === "login" ? "Sign in" : "Create account";
    $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
    $("password").minLength = mode === "register" ? 10 : 1;
  }
  $("loginTab").onclick = () => setMode("login");
  $("registerTab").onclick = () => setMode("register");
  if (new URLSearchParams(location.search).get("mode") === "register") setMode("register");
  $("authForm").onsubmit = async (e) => {
    e.preventDefault();
    $("authSubmit").disabled = true;
    try {
      const data = await request("/api/auth/" + (authMode === "login" ? "login" : "register"), {
        method: "POST",
        body: JSON.stringify({
          username: $("username").value.trim(),
          password: $("password").value,
        }),
      });
      renderUser(data.user);
    } catch (err) {
      notice(err.message, true);
    } finally {
      $("authSubmit").disabled = false;
    }
  };
  $("deleteAccountBtn").onclick = async () => {
    if (!user || user.username.toLowerCase() !== "mistarkitty") return;
    const confirmation = prompt(
      "PERMANENTLY delete your admin account, games, profile, and login sessions. This cannot be undone. Type " +
        user.username +
        " to confirm."
    );
    if (confirmation === null) return;
    try {
      const result = await request("/api/account/delete", {
        method: "POST",
        body: JSON.stringify({ confirmUsername: confirmation }),
      });
      if (!result.deleted) throw new Error("Account deletion was not confirmed by the server.");
      user = null;
      localStorage.removeItem("chessite-puzzle-elo");
      location.replace("/");
    } catch (error) {
      notice(error.message, true);
    }
  };
  $("logoutBtn").onclick = async () => {
    try {
      await request("/api/auth/logout", { method: "POST", body: "{}" });
      renderUser(null);
      notice("Signed out.");
    } catch (e) {
      notice(e.message, true);
    }
  };
  (async () => {
    try {
      const data = await request("/api/auth/me");
      renderUser(data.user);
    } catch (error) {
      notice(
        "Could not verify your session. Your account has not been signed out. " + error.message,
        true
      );
    }
  })();
})();
