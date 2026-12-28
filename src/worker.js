import { Chess } from "chess.js";

const encoder = new TextEncoder();
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (value) => b64(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const passwordHash = async (password, salt) => {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const normalized = salt.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const saltBytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  return b64(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: saltBytes, iterations: 100000, hash: "SHA-256" },
      key,
      256
    )
  );
};
const sessionCookies = (request) =>
  (request.headers.get("Cookie") || "")
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x.startsWith("chessite_session="))
    .map((x) => x.slice(17))
    .filter(Boolean);
const validUsername = (s) => typeof s === "string" && /^[A-Za-z0-9_]{3,20}$/.test(s);
const validPassword = (s) => typeof s === "string" && s.length >= 10 && s.length <= 128;
const timeControls = new Set([
  "1+0",
  "1+1",
  "2+0",
  "2+1",
  "3+0",
  "3+2",
  "5+0",
  "5+3",
  "10+0",
  "10+5",
  "15+10",
  "10s+1",
  "10s+0",
  "30+1",
  "30+0",
  "15+2",
  "15+0",
  "30s+1s",
  "30s+0s",
  "15s+2s",
  "15s+0s",
  "30m+1",
  "30m+0",
  "1h+0",
  "inf",
]);
const ultraControls = new Set([
  "10s+1",
  "10s+0",
  "30+1",
  "30+0",
  "15+2",
  "15+0",
  "30s+1s",
  "30s+0s",
  "15s+2s",
  "15s+0s",
]);
const classicalControls = new Set(["30m+1", "30m+0", "1h+0", "inf"]);
const parseControl = (tc) => {
  if (tc === "inf") return { initial: Number.POSITIVE_INFINITY, increment: 0 };
  if (tc === "1h+0") return { initial: 3600000, increment: 0 };
  if (tc === "30m+1" || tc === "30m+0")
    return { initial: 1800000, increment: tc.endsWith("+1") ? 1000 : 0 };
  if (tc === "10s+1" || tc === "10s+0")
    return { initial: 10000, increment: tc.endsWith("+1") ? 1000 : 0 };
  if (ultraControls.has(tc)) {
    const [base, increment] = tc.split("+").map((part) => Number.parseInt(part, 10));
    return { initial: base * 1000, increment: increment * 1000 };
  }
  const [base, increment] = tc.split("+").map(Number);
  return { initial: base * 60000, increment: increment * 1000 };
};
const ratingColumn = (tc) =>
  classicalControls.has(tc)
    ? "classical_rating"
    : ultraControls.has(tc)
      ? "ultrabullet_rating"
      : Number(tc.split("+")[0]) <= 2
        ? "bullet_rating"
        : Number(tc.split("+")[0]) <= 5
          ? "blitz_rating"
          : "rapid_rating";
const recordColumns = (tc) => {
  const p = classicalControls.has(tc)
    ? "classical"
    : ultraControls.has(tc)
      ? "ultrabullet"
      : Number(tc.split("+")[0]) <= 2
        ? "bullet"
        : Number(tc.split("+")[0]) <= 5
          ? "blitz"
          : "rapid";
  return { wins: p + "_wins", losses: p + "_losses", draws: p + "_draws" };
};
const detectedCountry = (request) => {
  const code = (request.cf?.country || request.headers.get("CF-IPCountry") || "").toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
};
const normalizeAvatarUrl = (value) => {
  if (typeof value !== "string") return value;
  for (const prefix of [
    "https://avatars.chessite.org/",
    "https://chessite-api.mistarkitty.workers.dev/api/avatars/",
    "https://chessite.org/api/avatars/",
    "https://chessite.pages.dev/api/avatars/",
  ])
    if (value.startsWith(prefix)) return "/api/avatars/" + value.slice(prefix.length);
  return value;
};

const stripeApi = async (env, path, params = null, method = "POST") => {
  if (!env.STRIPE_SECRET_KEY) throw new Error("Stripe is not configured.");
  const headers = { authorization: "Bearer " + env.STRIPE_SECRET_KEY };
  const options = { method, headers };
  if (params && method === "POST") {
    headers["content-type"] = "application/x-www-form-urlencoded";
    options.body = new URLSearchParams(params).toString();
  }
  const response = await fetch("https://api.stripe.com/v1/" + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Stripe request failed.");
  return data;
};
const verifyStripeWebhook = async (raw, signature, secret) => {
  if (!signature || !secret) return false;
  const parts = signature.split(",").map((x) => x.split("="));
  const timestamp = parts.find((x) => x[0] === "t")?.[1];
  const signatures = parts.filter((x) => x[0] === "v1").map((x) => x[1]);
  if (
    !timestamp ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    !signatures.length
  )
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + "." + raw))
  );
  const expected = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  return signatures.some((value) => {
    if (typeof value !== "string" || value.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ value.charCodeAt(i);
    return diff === 0;
  });
};
const syncStripeSubscription = async (
  env,
  subscription,
  customerId = null,
  fallbackUserId = null
) => {
  const customer = typeof subscription.customer === "string" ? subscription.customer : customerId;
  let userId = subscription.metadata?.chessite_user_id || fallbackUserId;
  if (!userId && customer) {
    const user = await env.DB.prepare("SELECT id FROM users WHERE stripe_customer_id=?")
      .bind(customer)
      .first();
    userId = user?.id || null;
  }
  if (!userId) throw new Error("Stripe subscription is not linked to a Chessite account.");
  const end = Number(subscription.current_period_end || 0) || null;
  const state = [
    "active",
    "trialing",
    "past_due",
    "unpaid",
    "canceled",
    "incomplete",
    "incomplete_expired",
    "paused",
  ].includes(subscription.status)
    ? subscription.status
    : "inactive";
  await env.DB.prepare(
    "UPDATE users SET stripe_customer_id=COALESCE(?,stripe_customer_id),stripe_subscription_id=?,membership_status=?,membership_period_end=?,membership_cancel_at_period_end=? WHERE id=?"
  )
    .bind(
      customer,
      subscription.id || null,
      state,
      end,
      subscription.cancel_at_period_end ? 1 : 0,
      userId
    )
    .run();
};

async function playFabRequest(env, endpoint, payload, titleId = env.PLAYFAB_TITLE_ID) {
  if (!titleId) throw new Error("PlayFab is not configured.");
  const response = await fetch("https://" + titleId + ".playfabapi.com/Client/" + endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...payload, TitleId: titleId }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.data) {
    return {
      ok: false,
      error: result?.error || "PlayFabError",
      message: result?.errorMessage || "PlayFab authentication failed.",
    };
  }
  return { ok: true, data: result.data };
}

async function playFabServerRequest(env, endpoint, payload, titleId = env.PLAYFAB_TITLE_ID) {
  const secretKey =
    titleId === env.PLAYFAB_TITLE_ID_2 ? env.PLAYFAB_SECRET_KEY_2 : env.PLAYFAB_SECRET_KEY;
  if (!titleId || !secretKey)
    return { ok: false, error: "PlayFab server credentials are not configured for this title." };
  const response = await fetch("https://" + titleId + ".playfabapi.com/Server/" + endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "X-SecretKey": secretKey },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.data)
    return {
      ok: false,
      error: result?.errorMessage || result?.error || "PlayFab server request failed.",
    };
  return { ok: true, data: result.data };
}
async function syncPlayFabProfile(env, user) {
  if (!user?.playfab_id) return;
  const result = await playFabServerRequest(
    env,
    "UpdateUserData",
    {
      PlayFabId: user.playfab_id,
      Permission: "Public",
      Data: {
        ChessiteProfileDescription: String(user.profile_description || "").slice(0, 160),
        ChessiteCountryCode: String(user.country_code || ""),
        ChessiteAvatarUrl: String(user.avatar_data || ""),
      },
    },
    user.playfab_title_id || env.PLAYFAB_TITLE_ID
  );
  if (!result.ok) console.error("PlayFab profile sync failed:", result.error);
}
async function syncPlayFabStatistics(env, user) {
  if (!user?.playfab_id) return;
  const statistics = [
    ["ChessiteRapid", user.rapid_rating],
    ["ChessiteBlitz", user.blitz_rating],
    ["ChessiteBullet", user.bullet_rating],
    ["ChessiteUltrabullet", user.ultrabullet_rating],
    ["ChessiteClassical", user.classical_rating],
    ["ChessitePuzzleElo", user.puzzle_rating],
    ["ChessitePuzzleBattle", user.puzzle_battle_rating],
    ["ChessiteWins", user.wins],
    ["ChessiteLosses", user.losses],
    ["ChessiteDraws", user.draws],
  ].map(([StatisticName, Value]) => ({ StatisticName, Value: Number(Value) || 0 }));
  const result = await playFabServerRequest(
    env,
    "UpdatePlayerStatistics",
    {
      PlayFabId: user.playfab_id,
      Statistics: statistics,
    },
    user.playfab_title_id || env.PLAYFAB_TITLE_ID
  );
  if (!result.ok) console.error("PlayFab statistics sync failed:", result.error);
}

async function currentUser(request, env) {
  const tokens = sessionCookies(request);
  if (!tokens.length) return null;
  let row = null;
  for (const token of tokens) {
    row = await env.DB.prepare(
      "SELECT u.id,u.username,u.playfab_id,u.playfab_title_id,u.rating,u.puzzle_rating,u.puzzle_battle_rating,u.rapid_rating,u.blitz_rating,u.bullet_rating,u.ultrabullet_rating,u.classical_rating,u.wins,u.losses,u.draws,u.is_banned,u.avatar_data,u.profile_description,u.country_code,u.chess_title,u.custom_title,u.profile_flair,u.piece_style,u.board_style,u.site_theme FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?"
    )
      .bind(await hash(token), Date.now())
      .first();
    if (row) break;
  }
  if (!row) return null;
  if (row && !row.country_code) {
    const country = detectedCountry(request);
    if (country) {
      await env.DB.prepare(
        "UPDATE users SET country_code=? WHERE id=? AND (country_code IS NULL OR country_code='')"
      )
        .bind(country, row.id)
        .run();
      row.country_code = country;
    }
  }
  if (
    row &&
    typeof row.avatar_data === "string" &&
    row.avatar_data.startsWith("data:image/jpeg;base64,") &&
    env.AVATARS &&
    env.AVATAR_PUBLIC_URL
  ) {
    try {
      const bytes = Uint8Array.from(
        atob(row.avatar_data.slice(row.avatar_data.indexOf(",") + 1)),
        (c) => c.charCodeAt(0)
      );
      const key = row.id + "/" + crypto.randomUUID() + ".jpg";
      await env.AVATARS.put(key, bytes, {
        httpMetadata: {
          contentType: "image/jpeg",
          cacheControl: "public, max-age=31536000, immutable",
        },
      });
      row.avatar_data = "/api/avatars/" + key;
      await env.DB.prepare("UPDATE users SET avatar_data=? WHERE id=?")
        .bind(row.avatar_data, row.id)
        .run();
    } catch (error) {
      console.error("Legacy avatar migration failed:", error);
    }
  }
  if (row && typeof row.avatar_data === "string" && /^https:\/\//.test(row.avatar_data)) {
    const normalized = normalizeAvatarUrl(row.avatar_data);
    if (normalized !== row.avatar_data) {
      row.avatar_data = normalized;
      await env.DB.prepare("UPDATE users SET avatar_data=? WHERE id=?")
        .bind(row.avatar_data, row.id)
        .run();
    }
  }
  return row || null;
}

async function issueSession(user, env) {
  const token = randomToken(),
    now = Date.now();
  await env.DB.prepare(
    "INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)"
  )
    .bind(await hash(token), user.id, now + 30 * 86400000, now)
    .run();
  return {
    "set-cookie": `chessite_session=${token}; Domain=.chessite.org; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`,
  };
}
async function roomRequest(env, matchId, user, action, body = {}) {
  const stub = env.MATCH_ROOMS.get(env.MATCH_ROOMS.idFromName(matchId));
  return stub.fetch("https://match/" + action, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: user.id, ...body }),
  });
}
async function api(request, env, url) {
  const path = url.pathname,
    method = request.method;
  if (path.startsWith("/api/avatars/") && method === "GET") {
    if (!env.AVATARS) return new Response("Avatar storage unavailable.", { status: 503 });
    let key;
    try {
      key = decodeURIComponent(path.slice("/api/avatars/".length));
    } catch {
      return new Response("Not found.", { status: 404 });
    }
    if (!key || key.split("/").some((part) => !part || part === "." || part === ".."))
      return new Response("Not found.", { status: 404 });
    const object = await env.AVATARS.get(key);
    if (!object) return new Response("Not found.", { status: 404 });
    const headers = new Headers();
    headers.set("content-type", object.httpMetadata?.contentType || "application/octet-stream");
    headers.set("cache-control", "public, max-age=31536000, immutable");
    headers.set("cross-origin-resource-policy", "cross-origin");
    headers.set("access-control-allow-origin", "*");
    if (object.httpEtag) headers.set("etag", object.httpEtag);
    return new Response(object.body, { headers });
  }
  if (path === "/api/cloud-eval" && method === "GET") {
    const fen = url.searchParams.get("fen") || "",
      multiPv = Number(url.searchParams.get("multiPv") || "5"),
      variant = url.searchParams.get("variant") || "standard";
    const cors = {
      "access-control-allow-origin": request.headers.get("Origin") || "*",
      vary: "Origin",
    };
    if (
      !fen ||
      fen.length > 200 ||
      !Number.isInteger(multiPv) ||
      multiPv < 1 ||
      multiPv > 5 ||
      variant !== "standard"
    )
      return json({ error: "Invalid cloud evaluation request." }, 400, cors);
    try {
      const upstreamUrl = new URL("https://lichess.org/api/cloud-eval");
      upstreamUrl.searchParams.set("fen", fen);
      upstreamUrl.searchParams.set("multiPv", String(multiPv));
      upstreamUrl.searchParams.set("variant", variant);
      const upstream = await fetch(upstreamUrl.toString(), {
        headers: { "user-agent": "Chessite chess analysis" },
        signal: AbortSignal.timeout(10000),
      });
      const payload = await upstream.text();
      return new Response(payload, {
        status: upstream.status,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=30",
          ...cors,
        },
      });
    } catch (error) {
      console.error("Lichess cloud evaluation unavailable:", error);
      return json({ error: "Lichess cloud evaluation is unavailable." }, 502, cors);
    }
  }
  if (path === "/api/analysis" && method === "POST") {
    if (!env.STOCKFISH_ORIGIN || !env.STOCKFISH_TOKEN)
      return json({ error: "Cloud Stockfish is not configured." }, 503);
    const body = await request.json().catch(() => null);
    if (
      !body ||
      typeof body.fen !== "string" ||
      body.fen.length > 200 ||
      !Number.isInteger(body.depth) ||
      body.depth < 1 ||
      body.depth > 24 ||
      !Number.isInteger(body.multi) ||
      body.multi < 1 ||
      body.multi > 16
    )
      return json({ error: "Invalid analysis request." }, 400);
    try {
      const upstream = await fetch(new URL("/analyze", env.STOCKFISH_ORIGIN), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + env.STOCKFISH_TOKEN,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(85000),
      });
      const payload = await upstream.text();
      return new Response(payload, {
        status: upstream.status,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "access-control-allow-origin": request.headers.get("Origin") || "*",
          vary: "Origin",
        },
      });
    } catch (error) {
      console.error("Stockfish upstream unavailable:", error);
      return json({ error: "Cloud Stockfish is unavailable." }, 502);
    }
  }
  if (path === "/api/auth/register" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    if (!validUsername(body.username))
      return json(
        { error: "Username must be 3-20 characters: letters, numbers, underscores." },
        400
      );
    if (!validPassword(body.password) || body.password.length > 100)
      return json({ error: "Password must be 10-100 characters." }, 400);
    const existing = await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE")
      .bind(body.username)
      .first();
    if (existing) return json({ error: "That username is already taken." }, 409);
    const reservationToken = crypto.randomUUID();
    await env.DB.prepare("DELETE FROM username_reservations WHERE expires_at<=?")
      .bind(Date.now())
      .run();
    try {
      await env.DB.prepare(
        "INSERT INTO username_reservations(username,reservation_token,expires_at) VALUES(?,?,?)"
      )
        .bind(body.username, reservationToken, Date.now() + 10 * 60 * 1000)
        .run();
    } catch {
      return json({ error: "That username is already taken or currently being registered." }, 409);
    }
    try {
      let playFabTitleId = env.PLAYFAB_TITLE_ID;
      let playFab = await playFabRequest(
        env,
        "RegisterPlayFabUser",
        {
          Username: body.username,
          Password: body.password,
          RequireBothUsernameAndEmail: false,
        },
        playFabTitleId
      );
      if (
        !playFab.ok &&
        playFab.error === "EvaluationModePlayerCountExceeded" &&
        env.PLAYFAB_TITLE_ID_2
      ) {
        playFabTitleId = env.PLAYFAB_TITLE_ID_2;
        playFab = await playFabRequest(
          env,
          "RegisterPlayFabUser",
          {
            Username: body.username,
            Password: body.password,
            RequireBothUsernameAndEmail: false,
          },
          playFabTitleId
        );
      }
      if (!playFab.ok) {
        const message =
          playFab.error === "UsernameNotAvailable"
            ? "That username is already taken."
            : playFab.error === "InvalidPassword"
              ? "PlayFab rejected that password. Use 10-100 characters."
              : playFab.error === "EvaluationModePlayerCountExceeded"
                ? "Both CHESSITE account servers are full. Registration is temporarily unavailable."
                : playFab.message;
        return json(
          { error: message },
          playFab.error === "UsernameNotAvailable"
            ? 409
            : playFab.error === "EvaluationModePlayerCountExceeded"
              ? 503
              : 400
        );
      }
      const salt = randomToken().slice(0, 32),
        digest = await passwordHash(body.password, salt),
        id = crypto.randomUUID(),
        now = Date.now(),
        country = detectedCountry(request),
        playFabId = playFab.data.PlayFabId || null;
      try {
        await env.DB.prepare(
          "INSERT INTO users(id,username,password_salt,password_hash,created_at,country_code,playfab_id,playfab_title_id) VALUES(?,?,?,?,?,?,?,?)"
        )
          .bind(id, body.username, salt, digest, now, country, playFabId, playFabTitleId)
          .run();
      } catch {
        return json(
          {
            error:
              "The account was created by PlayFab, but Chessite could not finish creating its profile. Contact support before trying to register again.",
          },
          500
        );
      }
      const user = {
        id,
        username: body.username,
        playfab_id: playFabId,
        playfab_title_id: playFabTitleId,
        rating: 1000,
        puzzle_rating: 1000,
        puzzle_battle_rating: 1000,
        rapid_rating: 1000,
        blitz_rating: 1000,
        bullet_rating: 1000,
        ultrabullet_rating: 1000,
        classical_rating: 1000,
        wins: 0,
        losses: 0,
        draws: 0,
        is_banned: 0,
        profile_description: "",
        country_code: country,
      };
      await Promise.all([syncPlayFabProfile(env, user), syncPlayFabStatistics(env, user)]);
      return json({ user }, 201, await issueSession(user, env));
    } finally {
      await env.DB.prepare("DELETE FROM username_reservations WHERE reservation_token=?")
        .bind(reservationToken)
        .run();
    }
  }
  if (path === "/api/auth/login" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    if (typeof body.username !== "string" || typeof body.password !== "string")
      return json({ error: "Enter your username and password." }, 400);
    let row = await env.DB.prepare(
      "SELECT id,username,password_salt,password_hash,rating,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws,is_banned,ban_reason,avatar_data,profile_description,country_code,profile_flair,playfab_id,playfab_title_id FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(body.username)
      .first();
    let playFabId = null;
    let playFabTitleId = row?.playfab_title_id || env.PLAYFAB_TITLE_ID;
    if (row?.playfab_id) {
      const playFab = await playFabRequest(
        env,
        "LoginWithPlayFab",
        {
          Username: body.username,
          Password: body.password,
        },
        playFabTitleId
      );
      if (!playFab.ok) return json({ error: "Incorrect username or password." }, 401);
      playFabId = playFab.data.PlayFabId || row.playfab_id;
    } else {
      row = await env.DB.prepare(
        "SELECT id,username,password_salt,password_hash,rating,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws,is_banned,ban_reason,avatar_data,profile_description,country_code,profile_flair,playfab_id,playfab_title_id FROM users WHERE username=? COLLATE NOCASE"
      )
        .bind(body.username)
        .first();
      if (!row || (await passwordHash(body.password, row.password_salt)) !== row.password_hash)
        return json({ error: "Incorrect username or password." }, 401);
      if (body.password.length <= 100) {
        let migration = await playFabRequest(
          env,
          "RegisterPlayFabUser",
          {
            Username: row.username,
            Password: body.password,
            RequireBothUsernameAndEmail: false,
          },
          playFabTitleId
        );
        if (
          !migration.ok &&
          migration.error === "EvaluationModePlayerCountExceeded" &&
          env.PLAYFAB_TITLE_ID_2
        ) {
          playFabTitleId = env.PLAYFAB_TITLE_ID_2;
          migration = await playFabRequest(
            env,
            "RegisterPlayFabUser",
            {
              Username: row.username,
              Password: body.password,
              RequireBothUsernameAndEmail: false,
            },
            playFabTitleId
          );
        }
        if (
          !migration.ok &&
          ["UsernameNotAvailable", "NameNotAvailable"].includes(migration.error)
        ) {
          return json(
            {
              error:
                "This account already exists in PlayFab with different login details. Contact support to recover it.",
            },
            409
          );
        }
        if (migration.ok) playFabId = migration.data.PlayFabId || null;
      }
    }
    if (row.is_banned)
      return json(
        { error: "This account is banned." + (row.ban_reason ? " Reason: " + row.ban_reason : "") },
        403
      );
    playFabId = playFabId || row.playfab_id || null;
    playFabTitleId = row.playfab_title_id || playFabTitleId || env.PLAYFAB_TITLE_ID;
    if (playFabId && (playFabId !== row.playfab_id || playFabTitleId !== row.playfab_title_id))
      await env.DB.prepare("UPDATE users SET playfab_id=?,playfab_title_id=? WHERE id=?")
        .bind(playFabId, playFabTitleId, row.id)
        .run();
    if (!row.country_code) {
      const country = detectedCountry(request);
      if (country) {
        await env.DB.prepare(
          "UPDATE users SET country_code=? WHERE id=? AND (country_code IS NULL OR country_code='')"
        )
          .bind(country, row.id)
          .run();
        row.country_code = country;
      }
    }
    const user = {
      id: row.id,
      username: row.username,
      playfab_id: playFabId,
      playfab_title_id: playFabTitleId,
      rating: row.rating,
      puzzle_rating: Number(row.puzzle_rating) || 1000,
      puzzle_battle_rating: Number(row.puzzle_battle_rating) || 1000,
      rapid_rating: row.rapid_rating,
      blitz_rating: row.blitz_rating,
      bullet_rating: row.bullet_rating,
      ultrabullet_rating: row.ultrabullet_rating,
      classical_rating: row.classical_rating,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      is_banned: row.is_banned,
      avatar_data: row.avatar_data || null,
      profile_description: row.profile_description || "",
      country_code: row.country_code || null,
      profile_flair: row.profile_flair || null,
    };
    await Promise.all([syncPlayFabProfile(env, user), syncPlayFabStatistics(env, user)]);
    return json({ user }, 200, await issueSession(user, env));
  }

  if (path === "/api/stripe/webhook" && method === "POST") {
    const raw = await request.text();
    if (raw.length > 1000000) return json({ error: "Webhook payload too large." }, 413);
    if (
      !(await verifyStripeWebhook(
        raw,
        request.headers.get("stripe-signature"),
        env.STRIPE_WEBHOOK_SECRET
      ))
    )
      return json({ error: "Invalid Stripe signature." }, 400);
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid webhook payload." }, 400);
    }
    const seen = await env.DB.prepare("SELECT id FROM stripe_webhook_events WHERE id=?")
      .bind(event.id || "")
      .first();
    if (seen) return json({ received: true, duplicate: true });
    const object = event.data?.object;
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      if (object?.mode === "subscription" && object.subscription) {
        const subscriptionId =
          typeof object.subscription === "string" ? object.subscription : object.subscription.id;
        const subscription = await stripeApi(env, "subscriptions/" + subscriptionId, null, "GET");
        await syncStripeSubscription(
          env,
          subscription,
          typeof object.customer === "string" ? object.customer : null,
          object.client_reference_id || object.metadata?.chessite_user_id || null
        );
      }
    } else if (
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      await syncStripeSubscription(env, object);
    }
    await env.DB.prepare("INSERT OR IGNORE INTO stripe_webhook_events(id,processed_at) VALUES(?,?)")
      .bind(event.id || crypto.randomUUID(), Date.now())
      .run();
    return json({ received: true });
  }
  if (path === "/api/membership/checkout" && method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (!env.STRIPE_PRICE_ID)
      return json({ error: "Chessite Plus pricing is not configured." }, 503);
    const member = await env.DB.prepare(
      "SELECT membership_status,membership_period_end FROM users WHERE id=?"
    )
      .bind(user.id)
      .first();
    if (
      member &&
      ["active", "trialing"].includes(member.membership_status) &&
      Number(member.membership_period_end || 0) * 1000 > Date.now()
    )
      return json({ error: "Your Chessite Plus membership is already active." }, 409);
    const params = {
      mode: "subscription",
      "line_items[0][price]": env.STRIPE_PRICE_ID,
      "line_items[0][quantity]": "1",
      success_url: "https://chessite.org/membership.html?checkout=success",
      cancel_url: "https://chessite.org/membership.html?checkout=cancelled",
      client_reference_id: user.id,
      "metadata[chessite_user_id]": user.id,
      "subscription_data[metadata][chessite_user_id]": user.id,
      billing_address_collection: "auto",
      "phone_number_collection[enabled]": "false",
    };
    const existing = await env.DB.prepare("SELECT stripe_customer_id FROM users WHERE id=?")
      .bind(user.id)
      .first();
    if (existing?.stripe_customer_id) params.customer = existing.stripe_customer_id;
    const session = await stripeApi(env, "checkout/sessions", params);
    if (!session.url) return json({ error: "Stripe did not return a checkout URL." }, 502);
    return json({ url: session.url });
  }
  if (path === "/api/membership/portal" && method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const row = await env.DB.prepare("SELECT stripe_customer_id FROM users WHERE id=?")
      .bind(user.id)
      .first();
    if (!row?.stripe_customer_id)
      return json({ error: "No Stripe customer is linked to this account yet." }, 404);
    const session = await stripeApi(env, "billing_portal/sessions", {
      customer: row.stripe_customer_id,
      return_url: "https://chessite.org/membership.html",
    });
    return json({ url: session.url });
  }
  if (path === "/api/membership/status" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const row = await env.DB.prepare(
      "SELECT membership_status,membership_period_end,membership_cancel_at_period_end FROM users WHERE id=?"
    )
      .bind(user.id)
      .first();
    const active =
      !!row &&
      ["active", "trialing"].includes(row.membership_status) &&
      Number(row.membership_period_end || 0) * 1000 > Date.now();
    return json({
      membership: {
        active,
        status: row?.membership_status || "free",
        periodEnd: row?.membership_period_end || null,
        cancelAtPeriodEnd: !!row?.membership_cancel_at_period_end,
      },
    });
  }
  if (path === "/api/profile/appearance" && method === "PUT") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const body = await request.json().catch(() => null);
    const pieceStyles = new Set([
      "default",
      "chessnut",
      "fantasy",
      "pixel",
      "governor",
      "celtic",
      "kosal",
    ]);
    const boardStyles = new Set([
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
    ]);
    const siteThemes = new Set([
      "classic",
      "red",
      "green",
      "pink",
      "purple",
      "ocean",
      "sunset",
      "midnight",
      "dynamic",
    ]);
    if (
      !body ||
      !pieceStyles.has(body.pieceStyle) ||
      !boardStyles.has(body.boardStyle) ||
      !siteThemes.has(body.siteTheme || "classic")
    )
      return json({ error: "Choose valid board, piece, and site styles." }, 400);
    const theme = body.siteTheme || "classic";
    await env.DB.prepare("UPDATE users SET piece_style=?,board_style=?,site_theme=? WHERE id=?")
      .bind(body.pieceStyle, body.boardStyle, theme, user.id)
      .run();
    return json({
      ok: true,
      piece_style: body.pieceStyle,
      board_style: body.boardStyle,
      site_theme: theme,
    });
  }
  if (path === "/api/profile/details" && method === "PUT") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.description !== "string" || body.description.length > 160)
      return json({ error: "Description must be 160 characters or fewer." }, 400);
    const country =
      body.countryCode === ""
        ? null
        : typeof body.countryCode === "string"
          ? body.countryCode.toUpperCase()
          : null;
    if (country !== null && !/^[A-Z]{2}$/.test(country))
      return json({ error: "Country must be a two-letter country code." }, 400);
    const allowedFlairs = new Set([
      ...["wP", "wN", "wB", "wR", "wQ", "wK", "bP", "bN", "bB", "bR", "bQ", "bK"].map(
        (piece) => "piece:" + piece
      ),
      ...["👽", "🐄", "👑", "🐸", "🐱", "🦖", "🚀", "💀", "🤖", "🐼", "🦆", "⭐"].map(
        (emoji) => "emoji:" + emoji
      ),
      ...[
        "brilliant",
        "great",
        "best",
        "forced",
        "good",
        "book",
        "inaccuracy",
        "mistake",
        "miss",
        "blunder",
      ].map((move) => "move:" + move),
      ...["extraordinary", "horrible", "amazing", "disastrous"].map((move) => "special:" + move),
    ]);
    const flair = body.flair === "" || body.flair == null ? null : body.flair;
    if (flair !== null && (typeof flair !== "string" || !allowedFlairs.has(flair)))
      return json({ error: "Choose one of the available profile flairs." }, 400);
    await env.DB.prepare(
      "UPDATE users SET profile_description=?,country_code=?,profile_flair=? WHERE id=?"
    )
      .bind(body.description.trim(), country, flair, user.id)
      .run();
    const updated = {
      ...user,
      profile_description: body.description.trim(),
      country_code: country,
      profile_flair: flair,
    };
    await syncPlayFabProfile(env, updated);
    return json({
      ok: true,
      profile_description: body.description.trim(),
      country_code: country,
      profile_flair: flair,
    });
  }
  if (path === "/api/profile/avatar" && method === "PUT") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (!env.AVATARS || !env.AVATAR_PUBLIC_URL)
      return json({ error: "Avatar storage is not configured." }, 503);
    const body = await request.json().catch(() => null);
    const avatar = body?.avatar;
    if (
      avatar !== null &&
      (typeof avatar !== "string" ||
        avatar.length > 24000 ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar))
    )
      return json({ error: "Upload a JPEG image smaller than 18 KB." }, 400);
    let avatarUrl = null;
    if (avatar !== null) {
      try {
        const bytes = Uint8Array.from(atob(avatar.slice(avatar.indexOf(",") + 1)), (c) =>
          c.charCodeAt(0)
        );
        if (bytes.length > 18000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff)
          return json({ error: "Upload a valid JPEG image smaller than 18 KB." }, 400);
        const key = user.id + "/" + crypto.randomUUID() + ".jpg";
        await env.AVATARS.put(key, bytes, {
          httpMetadata: {
            contentType: "image/jpeg",
            cacheControl: "public, max-age=31536000, immutable",
          },
        });
        avatarUrl = env.AVATAR_PUBLIC_URL.replace(/\/$/, "") + "/" + key;
      } catch (error) {
        console.error("Avatar upload failed:", error);
        return json({ error: "Avatar upload failed." }, 502);
      }
    }
    const previous = user.avatar_data;
    await env.DB.prepare("UPDATE users SET avatar_data=? WHERE id=?")
      .bind(avatarUrl, user.id)
      .run();
    try {
      await syncPlayFabProfile(env, { ...user, avatar_data: avatarUrl });
    } catch (error) {
      console.error("Avatar saved but PlayFab profile sync failed:", error);
    }
    const publicBase = env.AVATAR_PUBLIC_URL.replace(/\/$/, "");
    if (typeof previous === "string" && previous.startsWith(publicBase + "/")) {
      const oldKey = previous.slice(publicBase.length + 1);
      if (oldKey && !oldKey.includes("..")) await env.AVATARS.delete(oldKey).catch(() => {});
    }
    return json({ ok: true, avatar_data: avatarUrl });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const tokens = sessionCookies(request);
    for (const token of tokens) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?")
        .bind(await hash(token))
        .run();
    }
    return json({ ok: true }, 200, {
      "set-cookie":
        "chessite_session=; Domain=.chessite.org; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
    });
  }
  if (path === "/api/auth/me" && method === "GET") {
    const user = await currentUser(request, env);
    return user ? json({ user }) : json({ user: null }, 401);
  }
  if (path === "/api/my-saved-games" && method === "PUT") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const body = await request.json().catch(() => null);
    if (
      !body ||
      !Array.isArray(body.games) ||
      body.games.length > 300 ||
      JSON.stringify(body.games).length > 450000
    )
      return json({ error: "Invalid saved games payload." }, 400);
    const valid = body.games.filter(
      (g) =>
        g &&
        typeof g.id === "string" &&
        g.id.length <= 160 &&
        Array.isArray(g.moves) &&
        g.moves.length <= 2000
    );
    const statements = [
      env.DB.prepare("DELETE FROM user_saved_games WHERE user_id=?").bind(user.id),
      ...valid.map((g) =>
        env.DB.prepare(
          "INSERT INTO user_saved_games(id,user_id,game_json,created_at,updated_at) VALUES(?,?,?,?,?)"
        ).bind(
          g.id,
          user.id,
          JSON.stringify(g),
          Number.isFinite(Date.parse(g.date)) ? Date.parse(g.date) : Date.now(),
          Date.now()
        )
      ),
    ];
    await env.DB.batch(statements);
    return json({ ok: true, saved: valid.length });
  }
  if (path === "/api/my-ranked-games" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const rows = await env.DB.prepare(
      "SELECT match_id,game_json,created_at FROM ranked_games WHERE user_id=? ORDER BY created_at DESC LIMIT 200"
    )
      .bind(user.id)
      .all();
    const games = (rows.results || [])
      .map((row) => {
        try {
          return {
            ...JSON.parse(row.game_json),
            id: "ranked-" + row.match_id,
            rankedMatchId: row.match_id,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
    return json({ games }, 200, { "cache-control": "no-store" });
  }
  if (path === "/api/admin/user-ratings" && method === "PUT") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Owner access required." }, 403);
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const columns = {
      rapid: "rapid_rating",
      blitz: "blitz_rating",
      bullet: "bullet_rating",
      ultrabullet: "ultrabullet_rating",
      classical: "classical_rating",
      puzzle: "puzzle_rating",
      puzzlebattle: "puzzle_battle_rating",
    };
    const column = columns[body.category];
    if (
      !validUsername(username) ||
      !column ||
      !Number.isInteger(body.rating) ||
      body.rating < 0 ||
      body.rating > 10000
    )
      return json({ error: "Enter a valid player, rating category, and rating (0–10000)." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,username FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(username)
      .first();
    if (!target) return json({ error: "Player not found." }, 404);
    await env.DB.prepare("UPDATE users SET " + column + "=? WHERE id=?")
      .bind(body.rating, target.id)
      .run();
    if (["rapid", "blitz", "bullet", "ultrabullet", "classical"].includes(body.category)) {
      await env.DB.prepare(
        "INSERT INTO rating_history(user_id,category,rating,recorded_at,source) VALUES(?,?,?,?,?)"
      )
        .bind(target.id, body.category, body.rating, Date.now(), "admin")
        .run();
    }
    const synced = await env.DB.prepare(
      "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
    )
      .bind(target.id)
      .first();
    await syncPlayFabStatistics(env, synced);
    return json({
      ok: true,
      username: target.username,
      category: body.category,
      rating: body.rating,
    });
  }
  if (path === "/api/admin/user-titles" && method === "PUT") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Owner access required." }, 403);
    const body = await request.json().catch(() => ({}));
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const chessTitle =
      typeof body.chessTitle === "string" ? body.chessTitle.trim().toUpperCase() : "";
    const customTitle = typeof body.customTitle === "string" ? body.customTitle.trim() : "";
    const officialTitles = new Set(["", "GM", "WGM", "IM", "WIM", "FM", "WFM", "CM", "WCM"]);
    if (!validUsername(username)) return json({ error: "Enter a valid username." }, 400);
    if (!officialTitles.has(chessTitle)) return json({ error: "Choose a valid chess title." }, 400);
    if (customTitle.length > 24 || /[<>\n\r]/.test(customTitle))
      return json(
        { error: "Custom titles must be 24 characters or fewer and cannot contain markup." },
        400
      );
    const target = await env.DB.prepare(
      "SELECT id,username FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(username)
      .first();
    if (!target) return json({ error: "Player not found." }, 404);
    await env.DB.prepare("UPDATE users SET chess_title=?,custom_title=? WHERE id=?")
      .bind(chessTitle || null, customTitle || null, target.id)
      .run();
    return json({
      ok: true,
      username: target.username,
      chess_title: chessTitle,
      custom_title: customTitle,
    });
  }
  const ratingHistoryRoute = path.match(/^\/api\/users\/([^/]+)\/rating-history$/i);
  if (ratingHistoryRoute && method === "GET") {
    let historyUsername;
    try {
      historyUsername = decodeURIComponent(ratingHistoryRoute[1]);
    } catch {
      return json({ error: "Invalid username." }, 400);
    }
    if (!validUsername(historyUsername)) return json({ error: "User not found." }, 404);
    const category = (url.searchParams.get("category") || "classical").toLowerCase();
    if (!["rapid", "blitz", "bullet", "ultrabullet", "classical"].includes(category))
      return json({ error: "Invalid rating category." }, 400);
    const period = (url.searchParams.get("period") || "all").toLowerCase();
    const periods = {
      all: 0,
      "1y": 365 * 86400000,
      "6m": 183 * 86400000,
      "3m": 92 * 86400000,
      "1m": 31 * 86400000,
      "1w": 7 * 86400000,
    };
    if (!Object.prototype.hasOwnProperty.call(periods, period))
      return json({ error: "Invalid history period." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,is_banned FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(historyUsername)
      .first();
    const viewer = await currentUser(request, env);
    const isAdmin = !!viewer && viewer.username.toLowerCase() === "mistarkitty";
    if (!target || (target.is_banned && !isAdmin)) return json({ error: "User not found." }, 404);
    const since = periods[period] ? Date.now() - periods[period] : 0;
    const rows = await env.DB.prepare(
      "SELECT rating,recorded_at,source FROM rating_history WHERE user_id=? AND category=? AND recorded_at>=? ORDER BY recorded_at ASC,id ASC LIMIT 5000"
    )
      .bind(target.id, category, since)
      .all();
    return json({ category, period, points: rows.results || [] }, 200, {
      "cache-control": "private, no-store",
    });
  }
  const publicUserRoute = path.match(/^\/api\/users\/([^/]+)$/i);
  if (publicUserRoute && method === "GET") {
    let username;
    try {
      username = decodeURIComponent(publicUserRoute[1]);
    } catch {
      return json({ error: "Invalid username." }, 400);
    }
    if (!validUsername(username)) return json({ error: "User not found." }, 404);
    const viewer = await currentUser(request, env);
    const isAdmin = !!viewer && viewer.username.toLowerCase() === "mistarkitty";
    const row = await env.DB.prepare(
      "SELECT id,username,avatar_data,profile_description,country_code,chess_title,custom_title,profile_flair,piece_style,board_style,site_theme,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws,is_banned FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(username)
      .first();
    if (!row || (row.is_banned && !isAdmin)) return json({ error: "User not found." }, 404);
    const published = await env.DB.prepare(
      "SELECT id,game_json,created_at FROM public_games WHERE user_id=? ORDER BY created_at DESC LIMIT 50"
    )
      .bind(row.id)
      .all();
    const games = (published.results || []).map((item) => {
      let game = {};
      try {
        game = JSON.parse(item.game_json);
      } catch {}
      return {
        id: item.id,
        name: typeof game.name === "string" ? game.name : "",
        white: game.white || "White",
        black: game.black || "Black",
        result: game.result || "*",
        createdAt: item.created_at,
        moves: Array.isArray(game.moves) ? game.moves.length : 0,
        timeControl: game.timeControl || null,
      };
    });
    row.avatar_data = normalizeAvatarUrl(row.avatar_data);
    delete row.id;
    return json({ user: row, games }, 200, { "cache-control": "private, no-store" });
  }
  if (path === "/api/challenges" && method === "POST") {
    const sender = await currentUser(request, env);
    if (!sender) return json({ error: "Sign in first." }, 401);
    if (sender.is_banned) return json({ error: "This account is banned." }, 403);
    const body = await request.json().catch(() => ({})),
      targetName = typeof body.username === "string" ? body.username.trim() : "",
      tc = body.timeControl || "5+0",
      fen = typeof body.fen === "string" && body.fen.trim() ? body.fen.trim() : new Chess().fen();
    if (!validUsername(targetName)) return json({ error: "Enter a valid username." }, 400);
    if (!timeControls.has(tc)) return json({ error: "Choose a supported time control." }, 400);
    let position;
    try {
      position = new Chess(fen);
      if (position.isGameOver())
        return json({ error: "The starting position must have legal moves." }, 400);
    } catch {
      return json({ error: "That FEN is invalid." }, 400);
    }
    const target = await env.DB.prepare(
      "SELECT id,username,is_banned FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(targetName)
      .first();
    if (!target) return json({ error: "Player not found." }, 404);
    if (target.is_banned) return json({ error: "That player cannot be challenged." }, 400);
    if (target.id === sender.id) return json({ error: "You cannot challenge yourself." }, 400);
    const active = await env.DB.prepare(
      "SELECT id FROM matches WHERE (white_id=? OR black_id=? OR white_id=? OR black_id=?) AND status IN ('matched','active') LIMIT 1"
    )
      .bind(sender.id, sender.id, target.id, target.id)
      .first();
    if (active) return json({ error: "One of these players is already in a game." }, 409);
    const id = crypto.randomUUID(),
      now = Date.now(),
      customFen = position.fen() !== new Chess().fen(),
      rated = body.rated === true && !customFen;
    await env.DB.prepare(
      "INSERT INTO direct_challenges(id,from_user_id,to_user_id,time_control,fen,status,created_at,expires_at,rated) VALUES(?,?,?,?,?,'pending',?,?,?)"
    )
      .bind(id, sender.id, target.id, tc, position.fen(), now, now + 120000, rated ? 1 : 0)
      .run();
    return json({ ok: true, id, username: target.username }, 201);
  }
  if (path === "/api/challenges/inbox" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const rows = await env.DB.prepare(
      "SELECT c.id,c.time_control AS timeControl,c.fen,c.rated,c.created_at,u.username AS fromUsername FROM direct_challenges c JOIN users u ON u.id=c.from_user_id WHERE c.to_user_id=? AND c.status='pending' AND c.expires_at>? ORDER BY c.created_at DESC LIMIT 10"
    )
      .bind(user.id, Date.now())
      .all();
    return json({ challenges: rows.results || [] }, 200, { "cache-control": "no-store" });
  }
  if (path === "/api/challenges/outgoing" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    const rows = await env.DB.prepare(
      "SELECT c.id,c.status,c.match_id AS matchId,u.username AS toUsername FROM direct_challenges c JOIN users u ON u.id=c.to_user_id WHERE c.from_user_id=? AND c.created_at>? ORDER BY c.created_at DESC LIMIT 10"
    )
      .bind(user.id, Date.now() - 120000)
      .all();
    return json({ challenges: rows.results || [] }, 200, { "cache-control": "no-store" });
  }
  const challengeAction = path.match(/^\/api\/challenges\/([a-f0-9-]+)\/(accept|decline)$/i);
  if (challengeAction && method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const [, challengeId, action] = challengeAction;
    const challenge = await env.DB.prepare(
      "SELECT c.*,u.username AS fromUsername,u.avatar_data AS fromAvatar,u.blitz_rating AS fromRating FROM direct_challenges c JOIN users u ON u.id=c.from_user_id WHERE c.id=? AND c.to_user_id=?"
    )
      .bind(challengeId, user.id)
      .first();
    if (!challenge) return json({ error: "Challenge not found." }, 404);
    if (challenge.status !== "pending" || challenge.expires_at < Date.now())
      return json({ error: "This challenge has expired or was already answered." }, 409);
    if (action === "decline") {
      await env.DB.prepare(
        "UPDATE direct_challenges SET status='declined' WHERE id=? AND status='pending'"
      )
        .bind(challengeId)
        .run();
      return json({ ok: true, declined: true });
    }
    const active = await env.DB.prepare(
      "SELECT id FROM matches WHERE (white_id=? OR black_id=? OR white_id=? OR black_id=?) AND status IN ('matched','active') LIMIT 1"
    )
      .bind(user.id, user.id, challenge.from_user_id, challenge.from_user_id)
      .first();
    if (active) return json({ error: "One of these players is already in a game." }, 409);
    const matchId = crypto.randomUUID(),
      now = Date.now();
    const rated = !!challenge.rated && challenge.fen === new Chess().fen();
    await env.DB.prepare(
      "INSERT INTO matches(id,white_id,black_id,time_control,status,created_at,rated) VALUES(?,?,?,?,?,?,?)"
    )
      .bind(
        matchId,
        challenge.from_user_id,
        user.id,
        challenge.time_control,
        "matched",
        now,
        rated ? 1 : 0
      )
      .run();
    const room = env.MATCH_ROOMS.get(env.MATCH_ROOMS.idFromName(matchId));
    await room.fetch("https://match/init", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: matchId,
        whiteId: challenge.from_user_id,
        blackId: user.id,
        timeControl: challenge.time_control,
        fen: challenge.fen,
        rated,
      }),
    });
    await env.DB.prepare(
      "UPDATE direct_challenges SET status='accepted',match_id=? WHERE id=? AND status='pending'"
    )
      .bind(matchId, challengeId)
      .run();
    return json({
      ok: true,
      match: {
        id: matchId,
        opponent: challenge.fromUsername,
        opponentRating: challenge.fromRating,
        opponentAvatar: challenge.fromAvatar || null,
        color: "black",
        timeControl: challenge.time_control,
        rated,
      },
    });
  }
  if (path.startsWith("/api/puzzle-battles/")) {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const action = path.split("/").pop();
    const queue = env.MATCHMAKING.get(env.MATCHMAKING.idFromName("puzzle-battles"));
    if (action === "join" && method === "POST") {
      const active = await env.DB.prepare(
        "SELECT id FROM matches WHERE (white_id=? OR black_id=?) AND status IN ('matched','active') LIMIT 1"
      )
        .bind(user.id, user.id)
        .first();
      if (active)
        return json(
          { error: "Finish your current ranked game before joining a Puzzle Battle." },
          409
        );
      return queue.fetch("https://puzzle-battles/battle/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          username: user.username,
          rating: Number(user.puzzle_battle_rating) || 1000,
          avatarData: user.avatar_data || null,
          playFabId: user.playfab_id || null,
        }),
      });
    }
    if (action === "status" && method === "GET")
      return queue.fetch("https://puzzle-battles/battle/status?id=" + encodeURIComponent(user.id));
    if (action === "answer" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (typeof body.move !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(body.move))
        return json({ error: "Invalid move." }, 400);
      return queue.fetch("https://puzzle-battles/battle/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: user.id, move: body.move }),
      });
    }
    if (action === "leave" && method === "POST")
      return queue.fetch("https://puzzle-battles/battle/leave", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: user.id }),
      });
  }
  if (path === "/api/puzzles/leaderboard" && method === "GET") {
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 50));
    const rows = await env.DB.prepare(
      "SELECT username,chess_title,puzzle_rating FROM users WHERE is_banned=0 ORDER BY puzzle_rating DESC,created_at ASC LIMIT ?"
    )
      .bind(limit)
      .all();
    return json({
      players: (rows.results || []).map((row, index) => ({
        rank: index + 1,
        username: row.username,
        rating: Number(row.puzzle_rating) || 1000,
      })),
    });
  }
  if (path === "/api/puzzles/rating" && (method === "GET" || method === "PUT")) {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in to sync your Puzzle Elo." }, 401);
    if (method === "GET")
      return json({ rating: Number(user.puzzle_rating) || 1000, username: user.username });
    const body = await request.json().catch(() => null);
    if (!body || !Number.isSafeInteger(body.rating) || body.rating < 100)
      return json({ error: "Invalid Puzzle Elo." }, 400);
    await env.DB.prepare("UPDATE users SET puzzle_rating=? WHERE id=?")
      .bind(body.rating, user.id)
      .run();
    const synced = await env.DB.prepare(
      "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
    )
      .bind(user.id)
      .first();
    await syncPlayFabStatistics(env, synced);
    return json({ ok: true, rating: body.rating });
  }
  if (path.startsWith("/api/queue/")) {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const action = path.split("/").pop();
    if (action === "join" && method === "POST") {
      const active = await env.DB.prepare(
        "SELECT id FROM matches WHERE (white_id=? OR black_id=?) AND white_id!='chessite-randomfish' AND black_id!='chessite-randomfish' AND status IN ('matched','active') LIMIT 1"
      )
        .bind(user.id, user.id)
        .first();
      if (active) return json({ error: "Finish your current ranked game first." }, 409);
      const body = await request.json().catch(() => ({}));
      if (!timeControls.has(body.timeControl))
        return json({ error: "Choose a supported time control." }, 400);
      const rated = body.rated !== false,
        queue = env.MATCHMAKING.get(
          env.MATCHMAKING.idFromName(body.timeControl + ":" + (rated ? "rated" : "unrated"))
        );
      return queue.fetch("https://queue/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          username: user.username,
          rating: user[ratingColumn(body.timeControl)],
          avatarData: user.avatar_data || null,
          timeControl: body.timeControl,
          rated,
        }),
      });
    }
    if (action === "status" && method === "GET") {
      const tc = url.searchParams.get("timeControl"),
        rated = url.searchParams.get("rated") !== "0";
      if (!timeControls.has(tc)) return json({ error: "Invalid time control." }, 400);
      const stub = env.MATCHMAKING.get(
        env.MATCHMAKING.idFromName(tc + ":" + (rated ? "rated" : "unrated"))
      );
      return stub.fetch("https://queue/status?id=" + encodeURIComponent(user.id));
    }
    if (action === "leave" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (!timeControls.has(body.timeControl)) return json({ error: "Invalid time control." }, 400);
      const rated = body.rated !== false,
        stub = env.MATCHMAKING.get(
          env.MATCHMAKING.idFromName(body.timeControl + ":" + (rated ? "rated" : "unrated"))
        );
      return stub.fetch("https://queue/leave", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: user.id }),
      });
    }
  }
  if (path === "/api/ongoing-games" && method === "GET") {
    const filter = url.searchParams.get("type") || "all",
      sort = url.searchParams.get("sort") || "watching-desc",
      cutoff = Date.now() - 10000;
    const rows = await env.DB.prepare(
      "SELECT m.id,m.status,m.time_control AS timeControl,m.created_at,m.rated,w.username AS white,b.username AS black,COALESCE((SELECT COUNT(*) FROM match_spectators s WHERE s.match_id=m.id AND s.last_seen>?),0) AS spectators,CASE WHEN m.time_control IN ('inf','1h+0','30m+1','30m+0') THEN w.classical_rating WHEN m.time_control IN ('10s+1','10s+0','30+1','30+0','15+2','15+0','30s+1s','30s+0s','15s+2s','15s+0s') THEN w.ultrabullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=2 THEN w.bullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=5 THEN w.blitz_rating ELSE w.rapid_rating END AS whiteElo,CASE WHEN m.time_control IN ('inf','1h+0','30m+1','30m+0') THEN b.classical_rating WHEN m.time_control IN ('10s+1','10s+0','30+1','30+0','15+2','15+0') THEN b.ultrabullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=2 THEN b.bullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=5 THEN b.blitz_rating ELSE b.rapid_rating END AS blackElo FROM matches m JOIN users w ON w.id=m.white_id JOIN users b ON b.id=m.black_id WHERE m.status IN ('matched','active') AND m.white_id!='chessite-randomfish' AND m.black_id!='chessite-randomfish' AND (?='all' OR (?='ranked' AND m.rated=1) OR (?='unranked' AND m.rated=0)) LIMIT 200"
    )
      .bind(cutoff, filter, filter, filter)
      .all();
    const games = (rows.results || []).map((g) => ({
      ...g,
      whiteElo: Number(g.whiteElo) || 0,
      blackElo: Number(g.blackElo) || 0,
      spectators: Number(g.spectators) || 0,
      rated: !!g.rated,
    }));
    const compare = (a, b) =>
      sort === "watching-asc"
        ? a.spectators - b.spectators
        : sort === "newest"
          ? b.created_at - a.created_at
          : sort === "oldest"
            ? a.created_at - b.created_at
            : sort === "rating"
              ? b.whiteElo + b.blackElo - (a.whiteElo + a.blackElo)
              : b.spectators - a.spectators;
    games.sort(compare);
    return json({ games }, 200, { "cache-control": "no-store" });
  }
  const spectatorPresence = path.match(/^\/api\/matches\/([a-f0-9-]+)\/spectator-presence$/i);
  if (spectatorPresence && (method === "POST" || method === "DELETE")) {
    const matchId = spectatorPresence[1],
      body = method === "POST" ? await request.json().catch(() => ({})) : {},
      viewerId = typeof body.viewerId === "string" ? body.viewerId : "";
    if (!/^[a-zA-Z0-9-]{12,80}$/.test(viewerId))
      return json({ error: "Invalid spectator session." }, 400);
    const match = await env.DB.prepare("SELECT id,status FROM matches WHERE id=?")
      .bind(matchId)
      .first();
    if (!match || (method === "POST" && !["matched", "active"].includes(match.status)))
      return json({ error: "Game not found." }, 404);
    if (method === "POST")
      await env.DB.prepare(
        "INSERT INTO match_spectators(match_id,viewer_id,last_seen) VALUES(?,?,?) ON CONFLICT(match_id,viewer_id) DO UPDATE SET last_seen=excluded.last_seen"
      )
        .bind(matchId, viewerId, Date.now())
        .run();
    else
      await env.DB.prepare("DELETE FROM match_spectators WHERE match_id=? AND viewer_id=?")
        .bind(matchId, viewerId)
        .run();
    return json({ ok: true });
  }
  if (path === "/api/matches/current" && method === "GET") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const row = await env.DB.prepare(
      "SELECT m.id,m.time_control AS timeControl,m.rated,CASE WHEN m.white_id=? THEN 'white' ELSE 'black' END AS color, u.username AS opponent,u.avatar_data AS opponentAvatar,CASE WHEN m.time_control IN ('inf','1h+0','30m+1','30m+0') THEN u.classical_rating WHEN m.time_control IN ('10s+1','10s+0','30+1','30+0','15+2','15+0') THEN u.ultrabullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=2 THEN u.bullet_rating WHEN CAST(substr(m.time_control,1,instr(m.time_control,'+')-1) AS INTEGER)<=5 THEN u.blitz_rating ELSE u.rapid_rating END AS opponentRating FROM matches m JOIN users u ON u.id=CASE WHEN m.white_id=? THEN m.black_id ELSE m.white_id END WHERE (m.white_id=? OR m.black_id=?) AND m.white_id!='chessite-randomfish' AND m.black_id!='chessite-randomfish' AND m.status IN ('matched','active') ORDER BY m.created_at DESC LIMIT 1"
    )
      .bind(user.id, user.id, user.id, user.id)
      .first();
    return json({ match: row ? { ...row, rated: !!row.rated } : null });
  }
  const spectatorRoute = path.match(/^\/api\/matches\/([a-f0-9-]+)\/spectate$/i);
  if (spectatorRoute && method === "GET") {
    const matchId = spectatorRoute[1],
      match = await env.DB.prepare("SELECT id FROM matches WHERE id=?").bind(matchId).first();
    if (!match) return json({ error: "Game not found." }, 404);
    const stub = env.MATCH_ROOMS.get(env.MATCH_ROOMS.idFromName(matchId));
    return stub.fetch("https://match/spectate");
  }
  const matchRoute = path.match(/^\/api\/matches\/([a-f0-9-]+)\/(state|move|resign|claim)$/i);
  if (matchRoute) {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const [, matchId, action] = matchRoute;
    const match = await env.DB.prepare("SELECT id,white_id,black_id,status FROM matches WHERE id=?")
      .bind(matchId)
      .first();
    if (!match || (match.white_id !== user.id && match.black_id !== user.id))
      return json({ error: "Match not found." }, 404);
    if (action === "state" && method === "GET") return roomRequest(env, matchId, user, "state");
    if (action === "move" && method === "POST")
      return roomRequest(env, matchId, user, "move", await request.json().catch(() => ({})));
    if (action === "resign" && method === "POST") return roomRequest(env, matchId, user, "resign");
    if (action === "claim" && method === "POST") return roomRequest(env, matchId, user, "claim");
  }
  const publicGameRoute = path.match(/^\/api\/public-games\/([a-f0-9-]+)$/i);
  const publicGameReactionRoute = path.match(/^\/api\/public-games\/([a-f0-9-]+)\/reaction$/i);
  if (path === "/api/public-games" && method === "GET") {
    const viewer = await currentUser(request, env);
    const rows = await env.DB.prepare(
      "SELECT pg.id,pg.game_json,pg.created_at,u.username AS publisher,(SELECT COUNT(*) FROM public_game_reactions r WHERE r.game_id=pg.id AND r.liked=1) AS likes,CASE WHEN EXISTS(SELECT 1 FROM public_game_reactions r WHERE r.game_id=pg.id AND r.user_id=? AND r.liked=1) THEN 1 ELSE 0 END AS liked,CASE WHEN EXISTS(SELECT 1 FROM public_game_reactions r WHERE r.game_id=pg.id AND r.user_id=? AND r.favorited=1) THEN 1 ELSE 0 END AS favorited FROM public_games pg LEFT JOIN users u ON u.id=pg.user_id ORDER BY pg.created_at DESC LIMIT 100"
    )
      .bind(viewer?.id || "", viewer?.id || "")
      .all();
    const games = (rows.results || []).map((row) => {
      let game = {};
      try {
        game = JSON.parse(row.game_json);
      } catch {}
      return {
        id: row.id,
        name: game.name || "Untitled game",
        white: game.white || "White",
        black: game.black || "Black",
        result: game.result || "*",
        createdAt: row.created_at,
        moves: Array.isArray(game.moves) ? game.moves.length : 0,
        timeControl: game.timeControl || null,
        publisher: row.publisher || "Guest",
        likes: row.likes || 0,
        liked: !!row.liked,
        favorited: !!row.favorited,
      };
    });
    return json({ games }, 200, { "cache-control": "no-store" });
  }
  if (path === "/api/public-games" && method === "POST") {
    const owner = await currentUser(request, env);
    if (!owner) return json({ error: "Sign in to publish games." }, 401);
    if (owner.is_banned) return json({ error: "This account is banned." }, 403);
    const body = await request.json().catch(() => null);
    if (
      !body ||
      typeof body.ownerToken !== "string" ||
      body.ownerToken.length < 32 ||
      !body.game ||
      typeof body.game !== "object"
    )
      return json({ error: "Invalid public game." }, 400);
    const game = body.game;
    if (
      !Array.isArray(game.moves) ||
      game.moves.length > 1000 ||
      JSON.stringify(game).length > 450000
    )
      return json({ error: "Game is too large or has invalid moves." }, 413);
    const id = crypto.randomUUID(),
      now = Date.now();
    await env.DB.prepare(
      "INSERT INTO public_games(id,owner_token_hash,game_json,created_at,updated_at,user_id) VALUES(?,?,?,?,?,?)"
    )
      .bind(id, await hash(body.ownerToken), JSON.stringify(game), now, now, owner.id)
      .run();
    return json({ id, url: "/game.html?id=" + id }, 201);
  }
  if (publicGameReactionRoute && method === "POST") {
    const user = await currentUser(request, env);
    if (!user) return json({ error: "Sign in first." }, 401);
    if (user.is_banned) return json({ error: "This account is banned." }, 403);
    const id = publicGameReactionRoute[1],
      body = await request.json().catch(() => null);
    if (!body || !["like", "favorite"].includes(body.kind) || typeof body.active !== "boolean")
      return json({ error: "Invalid reaction." }, 400);
    const exists = await env.DB.prepare("SELECT id FROM public_games WHERE id=?").bind(id).first();
    if (!exists) return json({ error: "Public game not found." }, 404);
    const previous = await env.DB.prepare(
      "SELECT liked,favorited FROM public_game_reactions WHERE game_id=? AND user_id=?"
    )
      .bind(id, user.id)
      .first();
    const liked = body.kind === "like" ? (body.active ? 1 : 0) : previous?.liked || 0;
    const favorited = body.kind === "favorite" ? (body.active ? 1 : 0) : previous?.favorited || 0;
    if (!liked && !favorited)
      await env.DB.prepare("DELETE FROM public_game_reactions WHERE game_id=? AND user_id=?")
        .bind(id, user.id)
        .run();
    else
      await env.DB.prepare(
        "INSERT INTO public_game_reactions(game_id,user_id,liked,favorited,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(game_id,user_id) DO UPDATE SET liked=excluded.liked,favorited=excluded.favorited,updated_at=excluded.updated_at"
      )
        .bind(id, user.id, liked, favorited, Date.now(), Date.now())
        .run();
    const likes = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM public_game_reactions WHERE game_id=? AND liked=1"
    )
      .bind(id)
      .first();
    return json({ ok: true, likes: likes?.count || 0, liked: !!liked, favorited: !!favorited });
  }
  if (publicGameRoute) {
    const id = publicGameRoute[1];
    if (method === "GET") {
      const viewer = await currentUser(request, env);
      const row = await env.DB.prepare(
        "SELECT pg.game_json,pg.created_at,pg.updated_at,u.username AS publisher,(SELECT COUNT(*) FROM public_game_reactions r WHERE r.game_id=pg.id AND r.liked=1) AS likes,CASE WHEN EXISTS(SELECT 1 FROM public_game_reactions r WHERE r.game_id=pg.id AND r.user_id=? AND r.liked=1) THEN 1 ELSE 0 END AS liked,CASE WHEN EXISTS(SELECT 1 FROM public_game_reactions r WHERE r.game_id=pg.id AND r.user_id=? AND r.favorited=1) THEN 1 ELSE 0 END AS favorited FROM public_games pg LEFT JOIN users u ON u.id=pg.user_id WHERE pg.id=?"
      )
        .bind(viewer?.id || "", viewer?.id || "", id)
        .first();
      if (!row) return json({ error: "Public game not found." }, 404);
      try {
        return json(
          {
            game: JSON.parse(row.game_json),
            publisher: row.publisher || "Guest",
            likes: row.likes || 0,
            liked: !!row.liked,
            favorited: !!row.favorited,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          },
          200,
          { "cache-control": "no-store" }
        );
      } catch {
        return json({ error: "This public game is unavailable." }, 500);
      }
    }
    if (method === "PUT") {
      const ownerToken = request.headers.get("x-game-owner-token") || "";
      if (ownerToken.length < 32) return json({ error: "Owner authorization required." }, 401);
      const body = await request.json().catch(() => null);
      if (
        !body ||
        !body.game ||
        typeof body.game !== "object" ||
        !Array.isArray(body.game.moves) ||
        body.game.moves.length > 1000 ||
        JSON.stringify(body.game).length > 450000
      )
        return json({ error: "Invalid public game update." }, 400);
      const result = await env.DB.prepare(
        "UPDATE public_games SET game_json=?,updated_at=? WHERE id=? AND owner_token_hash=?"
      )
        .bind(JSON.stringify(body.game), Date.now(), id, await hash(ownerToken))
        .run();
      if (!result.meta?.changes)
        return json({ error: "Owner authorization failed or game not found." }, 403);
      return json({ ok: true, updatedAt: Date.now() });
    }
    if (method === "DELETE") {
      const ownerToken = request.headers.get("x-game-owner-token") || "";
      if (ownerToken.length < 32) return json({ error: "Owner authorization required." }, 401);
      const result = await env.DB.prepare(
        "DELETE FROM public_games WHERE id=? AND owner_token_hash=?"
      )
        .bind(id, await hash(ownerToken))
        .run();
      if (!result.meta?.changes)
        return json({ error: "Owner authorization failed or game not found." }, 403);
      return json({ ok: true });
    }
  }
  if (path === "/api/leaderboard" && method === "GET") {
    const category = url.searchParams.get("category") || "blitz";
    const cacheKey = new Request(
      new URL(
        "/__cache/leaderboard?category=" + encodeURIComponent(category),
        url.origin
      ).toString(),
      { method: "GET" }
    );
    const cached = await caches.default.match(cacheKey);
    if (cached) return cached;
    const columns = {
      rapid: "rapid_rating",
      blitz: "blitz_rating",
      bullet: "bullet_rating",
      ultrabullet: "ultrabullet_rating",
      classical: "classical_rating",
      puzzle: "puzzle_rating",
      puzzlebattle: "puzzle_battle_rating",
    };
    const stats = {
      rapid: ["rapid_wins", "rapid_losses", "rapid_draws"],
      blitz: ["blitz_wins", "blitz_losses", "blitz_draws"],
      bullet: ["bullet_wins", "bullet_losses", "bullet_draws"],
      ultrabullet: ["ultrabullet_wins", "ultrabullet_losses", "ultrabullet_draws"],
      classical: ["classical_wins", "classical_losses", "classical_draws"],
      puzzle: ["wins", "losses", "draws"],
      puzzlebattle: ["puzzle_battle_wins", "puzzle_battle_losses", "puzzle_battle_draws"],
    };
    const column = columns[category] || "blitz_rating",
      [wins, losses, draws] = stats[category] || stats.blitz;
    const rows = await env.DB.prepare(
      "SELECT username,avatar_data,country_code,chess_title," +
        column +
        " AS rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating," +
        wins +
        " AS wins," +
        losses +
        " AS losses," +
        draws +
        " AS draws FROM users WHERE is_banned=0 AND id NOT IN ('chessite-randomfish','chessite-blunderfish') AND lower(username) NOT IN ('blunderfish','randomfish') ORDER BY " +
        column +
        " DESC, " +
        wins +
        " DESC LIMIT 100"
    ).all();
    const players = (rows.results || []).map((player) => ({
      ...player,
      avatar_data: normalizeAvatarUrl(player.avatar_data),
    }));
    const response = json({ players }, 200, { "cache-control": "public, max-age=30" });
    await caches.default.put(cacheKey, response.clone());
    return response;
  }
  if (path === "/api/admin/user-games" && method === "GET") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const username = (url.searchParams.get("username") || "").trim();
    if (!validUsername(username)) return json({ error: "Enter a valid username." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,username,is_banned,ban_reason FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(username)
      .first();
    if (!target) return json({ error: "User not found." }, 404);
    const [ranked, published, saved] = await Promise.all([
      env.DB.prepare(
        "SELECT match_id,game_json,created_at FROM ranked_games WHERE user_id=? ORDER BY created_at DESC LIMIT 500"
      )
        .bind(target.id)
        .all(),
      env.DB.prepare(
        "SELECT id,game_json,created_at FROM public_games WHERE user_id=? ORDER BY created_at DESC LIMIT 500"
      )
        .bind(target.id)
        .all(),
      env.DB.prepare(
        "SELECT id,game_json,created_at FROM user_saved_games WHERE user_id=? ORDER BY created_at DESC LIMIT 500"
      )
        .bind(target.id)
        .all(),
    ]);
    const games = [
      ...(ranked.results || []).map((row) => {
        try {
          return {
            ...JSON.parse(row.game_json),
            id: "ranked-" + row.match_id,
            createdAt: row.created_at,
            source: "Ranked saved game",
            matchId: row.match_id,
          };
        } catch {
          return null;
        }
      }),
      ...(published.results || []).map((row) => {
        try {
          return {
            ...JSON.parse(row.game_json),
            id: row.id,
            createdAt: row.created_at,
            source: "Published game",
          };
        } catch {
          return null;
        }
      }),
      ...(saved.results || []).map((row) => {
        try {
          return {
            ...JSON.parse(row.game_json),
            id: row.id,
            createdAt: row.created_at,
            source: "Saved game",
          };
        } catch {
          return null;
        }
      }),
    ]
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter((game, index, all) => all.findIndex((other) => other.id === game.id) === index);
    return json(
      {
        username: target.username,
        is_banned: !!target.is_banned,
        ban_reason: target.ban_reason || "",
        games,
      },
      200,
      { "cache-control": "no-store" }
    );
  }
  if (path === "/api/admin/user-game" && method === "GET") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const username = (url.searchParams.get("username") || "").trim(),
      id = url.searchParams.get("id") || "";
    if (!validUsername(username) || !id || id.length > 200)
      return json({ error: "Invalid game request." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,username FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(username)
      .first();
    if (!target) return json({ error: "User not found." }, 404);
    let row = null;
    if (id.startsWith("ranked-"))
      row = await env.DB.prepare(
        "SELECT game_json FROM ranked_games WHERE user_id=? AND match_id=? ORDER BY created_at DESC LIMIT 1"
      )
        .bind(target.id, id.slice(7))
        .first();
    else {
      row = await env.DB.prepare("SELECT game_json FROM public_games WHERE user_id=? AND id=?")
        .bind(target.id, id)
        .first();
      if (!row)
        row = await env.DB.prepare(
          "SELECT game_json FROM user_saved_games WHERE user_id=? AND id=?"
        )
          .bind(target.id, id)
          .first();
    }
    if (!row) return json({ error: "Saved game not found." }, 404);
    try {
      return json({ game: JSON.parse(row.game_json), username: target.username }, 200, {
        "cache-control": "no-store",
      });
    } catch {
      return json({ error: "Saved game data is invalid." }, 500);
    }
  }
  if (path === "/api/account/delete" && method === "POST") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Only the admin account can use this endpoint." }, 403);
    const body = await request.json().catch(() => ({}));
    if (body.confirmUsername !== admin.username)
      return json({ error: "Enter your exact username to confirm account deletion." }, 400);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(admin.id),
      env.DB.prepare("DELETE FROM matches WHERE white_id=? OR black_id=?").bind(admin.id, admin.id),
      env.DB.prepare("DELETE FROM ranked_games WHERE user_id=?").bind(admin.id),
      env.DB.prepare("DELETE FROM user_saved_games WHERE user_id=?").bind(admin.id),
      env.DB.prepare("DELETE FROM public_games WHERE user_id=?").bind(admin.id),
      env.DB.prepare("DELETE FROM users WHERE id=?").bind(admin.id),
    ]);
    return json({ ok: true, deleted: true }, 200, {
      "set-cookie": "chessite_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
    });
  }
  if (path === "/api/admin/delete-user" && method === "POST") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const body = await request.json().catch(() => ({}));
    if (typeof body.username !== "string") return json({ error: "Enter a username." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,username,playfab_id,playfab_title_id FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(body.username.trim())
      .first();
    if (!target) return json({ error: "User not found." }, 404);
    if (target.username.toLowerCase() === "mistarkitty")
      return json({ error: "The admin account cannot be deleted." }, 400);
    if (target.playfab_id) {
      const playFabDeletion = await playFabServerRequest(
        env,
        "DeletePlayer",
        {
          PlayFabId: target.playfab_id,
        },
        target.playfab_title_id || env.PLAYFAB_TITLE_ID
      );
      if (!playFabDeletion.ok) {
        console.error(
          "Admin PlayFab account deletion failed:",
          target.username,
          playFabDeletion.error
        );
        return json(
          {
            error:
              "PlayFab account deletion failed. The Chessite account was left intact. " +
              playFabDeletion.error,
          },
          502
        );
      }
    }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM matches WHERE white_id=? OR black_id=?").bind(
        target.id,
        target.id
      ),
      env.DB.prepare("DELETE FROM ranked_games WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM user_saved_games WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM public_games WHERE user_id=?").bind(target.id),
      env.DB.prepare("DELETE FROM users WHERE id=?").bind(target.id),
    ]);
    return json({ ok: true, deleted: true, username: target.username });
  }
  if (path === "/api/admin/users" && method === "GET") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const rows = await env.DB.prepare(
      "SELECT username,is_banned,ban_reason FROM users WHERE lower(username)!='mistarkitty' ORDER BY username COLLATE NOCASE LIMIT 250"
    ).all();
    return json({ users: rows.results || [] });
  }
  if (path === "/api/admin/ban" && method === "POST") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const body = await request.json().catch(() => ({}));
    if (typeof body.username !== "string") return json({ error: "Enter a username." }, 400);
    const target = await env.DB.prepare(
      "SELECT id,username FROM users WHERE username=? COLLATE NOCASE"
    )
      .bind(body.username.trim())
      .first();
    if (!target) return json({ error: "User not found." }, 404);
    if (target.username.toLowerCase() === "mistarkitty")
      return json({ error: "You cannot ban the admin account." }, 400);
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 200) : "";
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE users SET is_banned=1,ban_reason=?,banned_at=?,banned_by=? WHERE id=?"
      ).bind(reason, Date.now(), admin.id, target.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.id),
    ]);
    return json({ ok: true, username: target.username, is_banned: 1 });
  }
  if (path === "/api/admin/unban" && method === "POST") {
    const admin = await currentUser(request, env);
    if (!admin || admin.username.toLowerCase() !== "mistarkitty")
      return json({ error: "Admin access required." }, 403);
    const body = await request.json().catch(() => ({}));
    if (typeof body.username !== "string") return json({ error: "Enter a username." }, 400);
    const result = await env.DB.prepare(
      "UPDATE users SET is_banned=0,ban_reason=NULL,banned_at=NULL,banned_by=NULL WHERE username=? COLLATE NOCASE AND lower(username)!='mistarkitty'"
    )
      .bind(body.username.trim())
      .run();
    if (!result.meta?.changes) return json({ error: "User not found or already unbanned." }, 404);
    return json({ ok: true, username: body.username.trim(), is_banned: 0 });
  }
  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return new Response("Chessite API", { status: 200 });
    if (request.method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": url.origin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    try {
      return await api(request, env, url);
    } catch (error) {
      console.error(error);
      return json({ error: "Server error." }, 500);
    }
  },
};

export class MatchmakingQueue {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.queue = [];
    this.battleQueue = [];
    this.battles = {};
    this.battleUsers = {};
    this.ready = this.state.blockConcurrencyWhile(async () => {
      this.queue = (await this.state.storage.get("queue")) || [];
      this.battleQueue = (await this.state.storage.get("battleQueue")) || [];
      this.battles = (await this.state.storage.get("battles")) || {};
      this.battleUsers = (await this.state.storage.get("battleUsers")) || {};
    });
  }
  async handlePuzzleBattle(url, request) {
    const path = url.pathname;
    if (path === "/battle-join" || path === "/battle/join") {
      const player = await request.json();
      if (this.battleUsers[player.id]) {
        const existing = this.battles[this.battleUsers[player.id]];
        if (existing && existing.status !== "finished")
          return json({
            status: existing.status,
            battle: this.battleSnapshot(existing, player.id),
          });
        delete this.battleUsers[player.id];
      }
      const now = Date.now();
      this.battleQueue = this.battleQueue.filter(
        (p) => p.id !== player.id && now - p.joinedAt < 120000
      );
      for (const [battleId, oldBattle] of Object.entries(this.battles)) {
        if (oldBattle.status === "finished" && now - (oldBattle.finishedAt || now) > 86400000) {
          delete this.battles[battleId];
          for (const oldPlayer of oldBattle.players) {
            if (this.battleUsers[oldPlayer.id] === battleId) delete this.battleUsers[oldPlayer.id];
          }
        }
      }
      const opponent = this.battleQueue
        .filter(
          (p) =>
            Math.abs((Number(p.rating) || 1000) - (Number(player.rating) || 1000)) <=
            Math.min(1200, 250 + Math.floor((now - p.joinedAt) / 15000) * 100)
        )
        .sort((a, b) => Math.abs(a.rating - player.rating) - Math.abs(b.rating - player.rating))[0];
      if (!opponent) {
        this.battleQueue.push({ ...player, joinedAt: Date.now() });
        await this.state.storage.put("battleQueue", this.battleQueue);
        return json({ status: "queued", position: this.battleQueue.length });
      }
      this.battleQueue = this.battleQueue.filter((p) => p.id !== opponent.id);
      const puzzles = await this.loadBattlePuzzles();
      if (puzzles.length < 5) {
        this.battleQueue.push(opponent);
        await this.state.storage.put("battleQueue", this.battleQueue);
        return json({ error: "Could not prepare enough puzzles. Try again." }, 503);
      }
      const id = crypto.randomUUID();
      const battle = {
        id,
        status: "active",
        startedAt: now,
        deadline: now + 180000,
        puzzles,
        players: [opponent, player].map((p) => ({
          id: p.id,
          username: p.username,
          rating: Number(p.rating) || 1000,
          avatar_data: p.avatarData || null,
          score: 0,
          mistakes: 0,
          puzzleIndex: 0,
          moveIndex: 0,
          fen: puzzles[0].fen,
          waitingForPuzzle: false,
          done: false,
        })),
        result: null,
        ratingChanges: {},
      };
      this.battles[id] = battle;
      this.battleUsers[opponent.id] = id;
      this.battleUsers[player.id] = id;
      await this.savePuzzleBattles();
      return json({ status: "active", battle: this.battleSnapshot(battle, player.id) });
    }
    if (path === "/battle/status" || path === "/battle/status/") {
      const userId = url.searchParams.get("id") || "";
      const now = Date.now();
      this.battleQueue = this.battleQueue.filter((p) => now - p.joinedAt < 120000);
      await this.state.storage.put("battleQueue", this.battleQueue);
      const battleId = this.battleUsers[userId];
      if (!battleId) {
        const item = this.battleQueue.find((p) => p.id === userId);
        return json({
          status: item ? "queued" : "idle",
          position: item ? this.battleQueue.indexOf(item) + 1 : 0,
        });
      }
      const battle = this.battles[battleId];
      if (!battle) {
        delete this.battleUsers[userId];
        return json({ status: "idle" });
      }
      await this.updatePuzzleBattle(battle);
      return json({ status: battle.status, battle: this.battleSnapshot(battle, userId) });
    }
    if (path === "/battle-answer" || path === "/battle/answer") {
      const body = await request.json().catch(() => ({}));
      const battleId = this.battleUsers[body.id];
      const battle = battleId && this.battles[battleId];
      if (!battle || battle.status !== "active")
        return json({ error: "Battle is no longer active." }, 409);
      await this.updatePuzzleBattle(battle);
      if (battle.status !== "active")
        return json({ status: battle.status, battle: this.battleSnapshot(battle, body.id) });
      const player = battle.players.find((p) => p.id === body.id);
      if (!player || player.done) return json({ error: "No active puzzle." }, 409);
      const puzzle = battle.puzzles[player.puzzleIndex];
      const expected = puzzle.solution[player.moveIndex];
      if (body.move !== expected) {
        player.mistakes++;
        if (player.mistakes >= 3) player.done = true;
        await this.updatePuzzleBattle(battle);
        await this.savePuzzleBattles();
        return json({
          correct: false,
          status: battle.status,
          battle: this.battleSnapshot(battle, body.id),
        });
      }
      const chess = new Chess(player.fen);
      const move = chess.move({
        from: body.move.slice(0, 2),
        to: body.move.slice(2, 4),
        promotion: body.move[4] || "q",
      });
      if (!move) return json({ error: "That move is not legal." }, 400);
      player.fen = chess.fen();
      player.moveIndex++;
      if (player.moveIndex < puzzle.solution.length) {
        const reply = puzzle.solution[player.moveIndex];
        const responseMove = chess.move({
          from: reply.slice(0, 2),
          to: reply.slice(2, 4),
          promotion: reply[4] || "q",
        });
        if (!responseMove) return json({ error: "Puzzle line is invalid." }, 500);
        player.fen = chess.fen();
        player.moveIndex++;
      }
      if (player.moveIndex >= puzzle.solution.length) this.advanceBattlePuzzle(player, battle);
      await this.extendPuzzleBattle(battle);
      await this.updatePuzzleBattle(battle);
      await this.savePuzzleBattles();
      return json({
        correct: true,
        status: battle.status,
        battle: this.battleSnapshot(battle, body.id),
      });
    }
    if (path === "/battle-leave" || path === "/battle/leave") {
      const { id } = await request.json().catch(() => ({}));
      this.battleQueue = this.battleQueue.filter((p) => p.id !== id);
      const battleId = this.battleUsers[id];
      const battle = battleId && this.battles[battleId];
      if (battle && battle.status === "active") {
        const opponent = battle.players.find((p) => p.id !== id);
        await this.finishPuzzleBattle(battle, opponent?.id || null, "forfeit");
      }
      delete this.battleUsers[id];
      await this.savePuzzleBattles();
      return json({ status: "idle" });
    }
    return json({ error: "Not found." }, 404);
  }
  async loadBattlePuzzles(minRating = 500, maxRating = 1200) {
    const base =
      "https://datasets-server.huggingface.co/rows?dataset=Lichess%2Fchess-puzzles&config=default&split=train&";
    const now = Date.now();
    const CACHE_KEY = "lichessPuzzleRowsCache";
    const CACHE_TTL = 10 * 60 * 1000;
    let cache = await this.state.storage.get(CACHE_KEY);
    let rows = Array.isArray(cache?.rows) ? cache.rows : [];

    // Reuse a shared puzzle sample for ten minutes instead of making
    // eight Hugging Face requests every time a battle starts or expands.
    if (
      (!cache || now - Number(cache.fetchedAt || 0) >= CACHE_TTL || rows.length < 100) &&
      now - Number(cache?.failedAt || 0) >= 60 * 1000
    ) {
      try {
        let total = Number(cache?.total) || 0;
        if (!total || now - Number(cache?.metaFetchedAt || 0) >= 6 * 60 * 60 * 1000) {
          const meta = await fetch(base + "offset=0&length=1", {
            signal: AbortSignal.timeout(10000),
          });
          if (!meta.ok) throw new Error("Puzzle dataset metadata request failed.");
          total = Number((await meta.json()).num_rows_total) || 0;
          if (!total) throw new Error("Puzzle dataset returned no rows.");
        }

        const freshRows = [];
        const offsets = new Set();
        for (let batch = 0; batch < 8; batch++) {
          const offset = Math.floor(Math.random() * Math.max(1, total - 100));
          if (offsets.has(offset)) continue;
          offsets.add(offset);
          try {
            const response = await fetch(base + "offset=" + offset + "&length=100", {
              signal: AbortSignal.timeout(12000),
            });
            if (!response.ok) continue;
            const data = await response.json();
            freshRows.push(...(data.rows || []).map((entry) => entry.row || {}));
          } catch (error) {
            console.error("Puzzle dataset batch request failed:", error);
          }
        }
        if (freshRows.length) {
          rows = freshRows;
          cache = {
            rows,
            total,
            fetchedAt: now,
            metaFetchedAt: now,
          };
          await this.state.storage.put(CACHE_KEY, cache);
        } else if (rows.length) {
          cache = { ...cache, failedAt: now };
          await this.state.storage.put(CACHE_KEY, cache);
        } else {
          return [];
        }
      } catch (error) {
        // Stale cached puzzles are better than repeatedly hitting an
        // unavailable dataset service. A later call will retry after TTL.
        console.error("Puzzle dataset refresh failed; using cached rows:", error);
        if (rows.length) {
          cache = { ...cache, failedAt: now };
          await this.state.storage.put(CACHE_KEY, cache);
        } else {
          return [];
        }
      }
    }

    const selected = [];
    const used = new Set();
    for (const row of rows) {
      if (!row.FEN || !row.Moves || used.has(row.PuzzleId)) continue;
      const rating = Number(row.Rating);
      if (!Number.isFinite(rating) || rating < minRating || rating > maxRating) continue;
      const moves = String(row.Moves).trim().split(" ").filter(Boolean);
      if (![2, 4, 6, 8].includes(moves.length)) continue;
      try {
        const chess = new Chess(row.FEN);
        const first = moves[0];
        const setup = chess.move({
          from: first.slice(0, 2),
          to: first.slice(2, 4),
          promotion: first[4] || "q",
        });
        if (!setup || chess.isGameOver()) continue;
        let valid = true;
        for (const uci of moves.slice(1)) {
          const played = chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci[4] || "q",
          });
          if (!played) {
            valid = false;
            break;
          }
        }
        if (!valid || (chess.isGameOver() && !chess.isCheckmate())) continue;
        const verify = new Chess(row.FEN);
        verify.move({
          from: first.slice(0, 2),
          to: first.slice(2, 4),
          promotion: first[4] || "q",
        });
        selected.push({
          id: String(row.PuzzleId || crypto.randomUUID()),
          fen: verify.fen(),
          solution: moves.slice(1),
          rating,
          themes: Array.isArray(row.Themes)
            ? row.Themes
            : String(row.Themes || "")
                .split(" ")
                .filter(Boolean),
        });
        used.add(row.PuzzleId);
      } catch {
        continue;
      }
    }
    selected.sort((a, b) => a.rating - b.rating);
    return selected.slice(0, Math.max(5, Math.min(20, selected.length)));
  }
  advanceBattlePuzzle(player, battle) {
    player.score++;
    player.puzzleIndex++;
    player.moveIndex = 0;
    player.waitingForPuzzle = player.puzzleIndex >= battle.puzzles.length;
    player.done = false;
    if (!player.waitingForPuzzle) player.fen = battle.puzzles[player.puzzleIndex].fen;
  }
  async extendPuzzleBattle(battle) {
    if (!battle.players.some((player) => player.waitingForPuzzle)) return;
    const previousRating = battle.puzzles[battle.puzzles.length - 1]?.rating || 500;
    const additions = await this.loadBattlePuzzles(
      previousRating + 1,
      Math.min(2600, previousRating + 500)
    );
    const used = new Set(battle.puzzles.map((puzzle) => puzzle.id));
    const fresh = additions.filter((puzzle) => !used.has(puzzle.id));
    battle.puzzles.push(...fresh);
    for (const player of battle.players) {
      if (!player.waitingForPuzzle) continue;
      player.waitingForPuzzle = false;
      if (player.puzzleIndex < battle.puzzles.length)
        player.fen = battle.puzzles[player.puzzleIndex].fen;
      else player.done = true;
    }
  }
  async updatePuzzleBattle(battle) {
    if (battle.status !== "active") return;
    if (Date.now() >= battle.deadline || battle.players.every((p) => p.done)) {
      const [a, b] = battle.players;
      let winner = null;
      if (a.score !== b.score) winner = a.score > b.score ? a.id : b.id;
      else if (a.mistakes !== b.mistakes) winner = a.mistakes < b.mistakes ? a.id : b.id;
      await this.finishPuzzleBattle(
        battle,
        winner,
        Date.now() >= battle.deadline ? "time" : "complete"
      );
    }
  }
  async finishPuzzleBattle(battle, winnerId, reason) {
    if (battle.status === "finished") return;
    battle.status = "finished";
    battle.finishedAt = Date.now();
    battle.result = { winnerId, reason };
    const [a, b] = await Promise.all(
      battle.players.map((p) =>
        this.env.DB.prepare(
          "SELECT id,username,playfab_id,puzzle_battle_rating,puzzle_battle_wins,puzzle_battle_losses,puzzle_battle_draws,puzzle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
        )
          .bind(p.id)
          .first()
      )
    );
    if (a && b) {
      const expectedA =
        1 /
        (1 +
          Math.pow(
            10,
            ((Number(b.puzzle_battle_rating) || 1000) - (Number(a.puzzle_battle_rating) || 1000)) /
              400
          ));
      const scoreA = winnerId === null ? 0.5 : winnerId === a.id ? 1 : 0;
      const deltaA = Math.round(24 * (scoreA - expectedA));
      const deltaB = -deltaA;
      battle.ratingChanges[a.id] = deltaA;
      battle.ratingChanges[b.id] = deltaB;
      const aWin = winnerId === a.id ? 1 : 0;
      const bWin = winnerId === b.id ? 1 : 0;
      const draw = winnerId === null ? 1 : 0;
      await this.env.DB.batch([
        this.env.DB.prepare(
          "UPDATE users SET puzzle_battle_rating=puzzle_battle_rating+?,puzzle_battle_wins=puzzle_battle_wins+?,puzzle_battle_losses=puzzle_battle_losses+?,puzzle_battle_draws=puzzle_battle_draws+? WHERE id=?"
        ).bind(deltaA, aWin, bWin, draw, a.id),
        this.env.DB.prepare(
          "UPDATE users SET puzzle_battle_rating=puzzle_battle_rating+?,puzzle_battle_wins=puzzle_battle_wins+?,puzzle_battle_losses=puzzle_battle_losses+?,puzzle_battle_draws=puzzle_battle_draws+? WHERE id=?"
        ).bind(deltaB, bWin, aWin, draw, b.id),
      ]);
      const [aSync, bSync] = await Promise.all([
        this.env.DB.prepare(
          "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
        )
          .bind(a.id)
          .first(),
        this.env.DB.prepare(
          "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
        )
          .bind(b.id)
          .first(),
      ]);
      await Promise.all([
        syncPlayFabStatistics(this.env, aSync),
        syncPlayFabStatistics(this.env, bSync),
      ]);
    }
    await this.savePuzzleBattles();
  }
  battleSnapshot(battle, userId) {
    const player = battle.players.find((p) => p.id === userId);
    const opponent = battle.players.find((p) => p.id !== userId);
    if (!player) return null;
    const puzzle =
      battle.status === "active" && !player.done && !player.waitingForPuzzle
        ? battle.puzzles[player.puzzleIndex]
        : null;
    return {
      id: battle.id,
      status: battle.status,
      startedAt: battle.startedAt,
      deadline: battle.deadline,
      result: battle.result,
      ratingChange: battle.ratingChanges[userId] ?? null,
      you: {
        username: player.username,
        rating: player.rating,
        avatar_data: player.avatar_data || null,
        score: player.score,
        mistakes: player.mistakes,
        puzzleIndex: player.puzzleIndex,
        done: player.done,
        fen: player.fen,
        waitingForPuzzle: !!player.waitingForPuzzle,
      },
      opponent: opponent
        ? {
            username: opponent.username,
            rating: opponent.rating,
            avatar_data: opponent.avatar_data || null,
            score: opponent.score,
            mistakes: opponent.mistakes,
            puzzleIndex: opponent.puzzleIndex,
            done: opponent.done,
          }
        : null,
      puzzle: puzzle
        ? {
            fen: player.fen,
            rating: puzzle.rating,
            themes: puzzle.themes,
            number: player.puzzleIndex + 1,
          }
        : null,
    };
  }
  async savePuzzleBattles() {
    await this.state.storage.put("battleQueue", this.battleQueue);
    await this.state.storage.put("battles", this.battles);
    await this.state.storage.put("battleUsers", this.battleUsers);
  }
  async fetch(request) {
    await this.ready;
    return this.state.blockConcurrencyWhile(async () => {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/battle")) return this.handlePuzzleBattle(url, request);
      if (url.pathname === "/join") {
        const player = await request.json();
        const previous = await this.state.storage.get("match:" + player.id);
        if (previous) {
          const existing = await this.env.DB.prepare("SELECT status FROM matches WHERE id=?")
            .bind(previous.id)
            .first();
          if (existing && ["matched", "active"].includes(existing.status))
            return json({ status: "matched", match: previous });
          await this.state.storage.delete("match:" + player.id);
        }
        this.queue = this.queue.filter((p) => p.id !== player.id);
        const opponent = this.queue
          .filter((p) => p.id !== player.id)
          .sort(
            (a, b) => Math.abs(a.rating - player.rating) - Math.abs(b.rating - player.rating)
          )[0];
        if (opponent) {
          this.queue = this.queue.filter((p) => p.id !== opponent.id);
          const id = crypto.randomUUID(),
            now = Date.now();
          const white = Math.random() < 0.5 ? player : opponent,
            black = white === player ? opponent : player;
          await this.env.DB.prepare(
            "INSERT INTO matches(id,white_id,black_id,time_control,status,created_at,rated) VALUES(?,?,?,?,?,?,?)"
          )
            .bind(
              id,
              white.id,
              black.id,
              player.timeControl,
              "matched",
              now,
              player.rated === false ? 0 : 1
            )
            .run();
          await this.state.storage.put("queue", this.queue);
          const match = {
            id,
            whiteId: white.id,
            blackId: black.id,
            timeControl: player.timeControl,
            createdAt: now,
            rated: player.rated !== false,
          };
          const room = this.env.MATCH_ROOMS.get(this.env.MATCH_ROOMS.idFromName(id));
          await room.fetch("https://match/init", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(match),
          });
          await this.state.storage.put("match:" + player.id, {
            id,
            opponent: opponent.username,
            opponentRating: opponent.rating,
            opponentAvatar: opponent.avatarData || null,
            color: white.id === player.id ? "white" : "black",
            timeControl: player.timeControl,
            rated: player.rated !== false,
          });
          await this.state.storage.put("match:" + opponent.id, {
            id,
            opponent: player.username,
            opponentRating: player.rating,
            opponentAvatar: player.avatarData || null,
            color: white.id === opponent.id ? "white" : "black",
            timeControl: player.timeControl,
            rated: player.rated !== false,
          });
          return json({
            status: "matched",
            match: await this.state.storage.get("match:" + player.id),
          });
        }
        this.queue.push({ ...player, joinedAt: Date.now() });
        await this.state.storage.put("queue", this.queue);
        return json({ status: "queued", position: this.queue.length });
      }
      if (url.pathname === "/status") {
        const id = url.searchParams.get("id");
        const match = await this.state.storage.get("match:" + id);
        if (match) {
          const existing = await this.env.DB.prepare("SELECT status FROM matches WHERE id=?")
            .bind(match.id)
            .first();
          if (existing && ["matched", "active"].includes(existing.status))
            return json({ status: "matched", match });
          await this.state.storage.delete("match:" + id);
        }
        const item = this.queue.find((p) => p.id === id);
        return json({
          status: item ? "queued" : "idle",
          position: item ? this.queue.indexOf(item) + 1 : 0,
        });
      }
      if (url.pathname === "/leave") {
        const { id } = await request.json();
        this.queue = this.queue.filter((p) => p.id !== id);
        await this.state.storage.put("queue", this.queue);
        return json({ status: "idle" });
      }
      return json({ error: "Not found." }, 404);
    });
  }
}
export class MatchRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.data = null;
    this.ready = this.state.blockConcurrencyWhile(async () => {
      this.data = (await this.state.storage.get("game")) || null;
    });
  }
  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    if (url.pathname === "/init" && request.method === "POST") {
      if (!this.data) {
        const m = await request.json();
        const tc = parseControl(m.timeControl);
        const startFen = new Chess(m.fen || new Chess().fen()).fen(),
          customFen = startFen !== new Chess().fen();
        this.data = {
          ...m,
          startFen,
          fen: startFen,
          moves: [],
          clocks: { white: tc.initial, black: tc.initial },
          increment: tc.increment,
          startedAt: null,
          lastTick: null,
          turnStartedAt: null,
          status: "matched",
          result: null,
          reason: null,
          rated: m.rated !== false && !customFen,
        };
        if (customFen)
          await this.env.DB.prepare("UPDATE matches SET rated=0 WHERE id=?").bind(m.id).run();
        await this.state.storage.put("game", this.data);
      }
      return json({ ok: true });
    }
    if (!this.data) return json({ error: "Match is not ready." }, 404);
    if (url.pathname === "/spectate" && request.method === "GET")
      return json(await this.snapshot());
    const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
    const side =
      body.userId === this.data.whiteId
        ? "white"
        : body.userId === this.data.blackId
          ? "black"
          : null;
    if (!side) return json({ error: "You are not a player in this match." }, 403);
    if (url.pathname === "/claim" && request.method === "POST") return this.claim(side);
    if (url.pathname === "/state") return json(await this.snapshot());
    if (url.pathname === "/move") return this.play(side, body);
    if (url.pathname === "/resign") return this.resign(side);
    return json({ error: "Not found." }, 404);
  }
  async snapshot() {
    const g = this.data;
    if (g.status === "matched") {
      g.status = "active";
      g.startedAt = Date.now();
      g.lastTick = g.startedAt;
      g.turnStartedAt = g.startedAt;
      await this.env.DB.prepare("UPDATE matches SET status='active' WHERE id=?").bind(g.id).run();
    }
    if (g.status === "active" && !g.turnStartedAt) g.turnStartedAt = Date.now();
    if (g.status === "active" && g.lastTick !== null) {
      const now = Date.now(),
        turn = g.fen.split(" ")[1] === "w" ? "white" : "black";
      g.clocks[turn] -= Math.max(0, now - g.lastTick);
      g.lastTick = now;
      if (g.clocks[turn] <= 0) await this.finish(turn === "white" ? "black" : "white", "flagged");
    }
    await this.state.storage.put("game", this.data);
    return this.publicState();
  }
  publicState() {
    const g = this.data,
      chess = new Chess(g.fen),
      history = new Chess(g.startFen || new Chess().fen()),
      historyFens = [history.fen()];
    for (const m of g.moves) {
      try {
        history.move({ from: m.from, to: m.to, promotion: m.promotion || "q" });
        historyFens.push(history.fen());
      } catch {
        break;
      }
    }
    return {
      status: g.status,
      fen: g.fen,
      historyFens,
      moves: g.moves,
      legalMoves:
        g.status === "finished"
          ? []
          : chess.moves({ verbose: true }).map((m) => ({
              from: m.from,
              to: m.to,
              capture: !!m.captured,
              promotion: m.promotion || null,
            })),
      clocks: g.clocks,
      turn: g.fen.split(" ")[1] === "w" ? "white" : "black",
      whiteId: g.whiteId,
      blackId: g.blackId,
      result: g.result,
      reason: g.reason,
      startedAt: g.startedAt,
      turnStartedAt: g.turnStartedAt,
      isClassical: classicalControls.has(g.timeControl),
    };
  }
  async claim(side) {
    const g = this.data;
    if (g.status === "finished") return json({ game: this.publicState() });
    if (!classicalControls.has(g.timeControl))
      return json({ error: "The inactivity claim is only available in classical games." }, 400);
    const turn = g.fen.split(" ")[1] === "w" ? "white" : "black";
    if (turn === side) return json({ error: "Your opponent is not currently to move." }, 409);
    if (!g.turnStartedAt) {
      g.turnStartedAt = Date.now();
      await this.state.storage.put("game", g);
      return json(
        { error: "The inactivity timer has just started. Wait 15 minutes before claiming." },
        409
      );
    }
    const elapsed = Date.now() - g.turnStartedAt;
    if (elapsed < 15 * 60 * 1000)
      return json({ error: "Your opponent has not been inactive for 15 minutes yet." }, 409);
    return this.finish(side, "inactive");
  }
  async resign(side) {
    const g = this.data;
    if (g.status === "finished") return json({ game: this.publicState() });
    const now = Date.now();
    if (g.status === "active" && g.lastTick !== null) {
      const turn = g.fen.split(" ")[1] === "w" ? "white" : "black";
      g.clocks[turn] -= Math.max(0, now - g.lastTick);
      g.lastTick = now;
      if (turn === side && g.clocks[turn] <= 0)
        return this.finish(turn === "white" ? "black" : "white", "flagged");
    }
    return this.finish(side === "white" ? "black" : "white", "resignation");
  }
  async play(side, body) {
    const g = this.data;
    if (g.status === "finished")
      return json({ error: "This game is already over.", game: this.publicState() }, 409);
    if (g.status === "matched") {
      g.status = "active";
      g.startedAt = Date.now();
      g.lastTick = g.startedAt;
      g.turnStartedAt = g.startedAt;
      await this.env.DB.prepare("UPDATE matches SET status='active' WHERE id=?").bind(g.id).run();
    }
    const turn = g.fen.split(" ")[1] === "w" ? "white" : "black";
    if (turn !== side)
      return json({ error: "It is not your turn.", game: this.publicState() }, 409);
    const now = Date.now();
    if (g.lastTick !== null) {
      g.clocks[side] -= Math.max(0, now - g.lastTick);
      if (g.clocks[side] <= 0) {
        await this.finish(side === "white" ? "black" : "white", "flagged");
        return json({ error: "Your clock ran out.", game: this.publicState() }, 409);
      }
    }
    const chess = new Chess(g.fen);
    let move;
    try {
      move = chess.move({ from: body.from, to: body.to, promotion: body.promotion || "q" });
    } catch {
      move = null;
    }
    if (!move) {
      g.lastTick = now;
      await this.state.storage.put("game", g);
      return json({ error: "Illegal move.", game: this.publicState() }, 400);
    }
    g.fen = chess.fen();
    g.moves.push({
      san: move.san,
      from: move.from,
      to: move.to,
      promotion: move.promotion || null,
      color: side,
    });
    g.clocks[side] += g.increment;
    g.lastTick = now;
    g.turnStartedAt = now;
    g.status = "active";
    if (chess.isGameOver()) {
      let winner = null,
        reason = "draw";
      if (chess.isCheckmate()) {
        winner = side;
        reason = "checkmate";
      } else if (chess.isStalemate()) reason = "stalemate";
      else if (chess.isThreefoldRepetition()) reason = "threefold repetition";
      else if (chess.isInsufficientMaterial()) reason = "insufficient material";
      else if (chess.isDraw()) reason = "draw";
      if (winner) await this.finish(winner, reason);
      else await this.finish("draw", reason);
    } else await this.state.storage.put("game", g);
    return json({ game: this.publicState() });
  }
  async finish(winner, reason) {
    const g = this.data;
    if (g.status === "finished") return json({ game: this.publicState() });
    g.status = "finished";
    g.result = winner === "draw" ? "draw" : winner;
    g.reason = reason;
    g.lastTick = null;
    const column = ratingColumn(g.timeControl),
      records = recordColumns(g.timeControl);
    const white = await this.env.DB.prepare(
      "SELECT id,username," + column + " AS rating FROM users WHERE id=?"
    )
      .bind(g.whiteId)
      .first();
    const black = await this.env.DB.prepare(
      "SELECT id,username," + column + " AS rating FROM users WHERE id=?"
    )
      .bind(g.blackId)
      .first();
    await this.env.DB.prepare(
      "UPDATE matches SET status='finished',result=?,finished_at=? WHERE id=?"
    )
      .bind(g.result, Date.now(), g.id)
      .run();
    if (white && black && g.rated !== false) {
      const score = winner === "draw" ? 0.5 : winner === "white" ? 1 : 0;
      const expected = 1 / (1 + Math.pow(10, (black.rating - white.rating) / 400));
      const delta = Math.round(32 * (score - expected));
      const wd = winner === "draw" ? 0 : winner === "white" ? 1 : -1,
        bd = -wd;
      await this.env.DB.batch([
        this.env.DB.prepare(
          "UPDATE users SET " +
            column +
            "=" +
            column +
            "+?," +
            records.wins +
            "=" +
            records.wins +
            "+?," +
            records.losses +
            "=" +
            records.losses +
            "+?," +
            records.draws +
            "=" +
            records.draws +
            "+?,wins=wins+?,losses=losses+?,draws=draws+? WHERE id=?"
        ).bind(
          delta,
          wd === 1 ? 1 : 0,
          wd === -1 ? 1 : 0,
          wd === 0 ? 1 : 0,
          wd === 1 ? 1 : 0,
          wd === -1 ? 1 : 0,
          wd === 0 ? 1 : 0,
          white.id
        ),
        this.env.DB.prepare(
          "UPDATE users SET " +
            column +
            "=" +
            column +
            "-?," +
            records.wins +
            "=" +
            records.wins +
            "+?," +
            records.losses +
            "=" +
            records.losses +
            "+?," +
            records.draws +
            "=" +
            records.draws +
            "+?,wins=wins+?,losses=losses+?,draws=draws+? WHERE id=?"
        ).bind(
          delta,
          bd === 1 ? 1 : 0,
          bd === -1 ? 1 : 0,
          bd === 0 ? 1 : 0,
          bd === 1 ? 1 : 0,
          bd === -1 ? 1 : 0,
          bd === 0 ? 1 : 0,
          black.id
        ),
        this.env.DB.prepare(
          "INSERT INTO rating_history(user_id,category,rating,recorded_at,source) VALUES(?,?,?,?,?)"
        ).bind(
          white.id,
          classicalControls.has(g.timeControl)
            ? "classical"
            : ultraControls.has(g.timeControl)
              ? "ultrabullet"
              : Number(g.timeControl.split("+")[0]) <= 2
                ? "bullet"
                : Number(g.timeControl.split("+")[0]) <= 5
                  ? "blitz"
                  : "rapid",
          white.rating + delta,
          Date.now(),
          "ranked_game"
        ),
        this.env.DB.prepare(
          "INSERT INTO rating_history(user_id,category,rating,recorded_at,source) VALUES(?,?,?,?,?)"
        ).bind(
          black.id,
          classicalControls.has(g.timeControl)
            ? "classical"
            : ultraControls.has(g.timeControl)
              ? "ultrabullet"
              : Number(g.timeControl.split("+")[0]) <= 2
                ? "bullet"
                : Number(g.timeControl.split("+")[0]) <= 5
                  ? "blitz"
                  : "rapid",
          black.rating - delta,
          Date.now(),
          "ranked_game"
        ),
      ]);
      const [whiteSync, blackSync] = await Promise.all([
        this.env.DB.prepare(
          "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
        )
          .bind(white.id)
          .first(),
        this.env.DB.prepare(
          "SELECT playfab_id,playfab_title_id,puzzle_rating,puzzle_battle_rating,rapid_rating,blitz_rating,bullet_rating,ultrabullet_rating,classical_rating,wins,losses,draws FROM users WHERE id=?"
        )
          .bind(black.id)
          .first(),
      ]);
      await Promise.all([
        syncPlayFabStatistics(this.env, whiteSync),
        syncPlayFabStatistics(this.env, blackSync),
      ]);
      const savedGame = {
        name: (white.username || "White") + " vs " + (black.username || "Black"),
        date: new Date().toISOString(),
        mode: "online",
        white: white.username || "White",
        black: black.username || "Black",
        whiteElo: white.rating,
        blackElo: black.rating,
        result: winner === "draw" ? "1/2-1/2" : winner === "white" ? "1-0" : "0-1",
        timeControl: g.timeControl,
        startFen: g.startFen || new Chess().fen(),
        moves: (g.moves || []).map((m) => ({
          from: m.from,
          to: m.to,
          san: m.san,
          promotion: m.promotion || null,
        })),
        analysis: null,
      };
      const savedJson = JSON.stringify(savedGame),
        created = Date.now();
      await this.env.DB.batch([
        this.env.DB.prepare(
          "INSERT OR IGNORE INTO ranked_games(id,user_id,match_id,game_json,created_at) VALUES(?,?,?,?,?)"
        ).bind(g.id + "-" + white.id, white.id, g.id, savedJson, created),
        this.env.DB.prepare(
          "INSERT OR IGNORE INTO ranked_games(id,user_id,match_id,game_json,created_at) VALUES(?,?,?,?,?)"
        ).bind(g.id + "-" + black.id, black.id, g.id, savedJson, created),
      ]);
    }
    await this.state.storage.put("game", g);
    return json({ game: this.publicState() });
  }
}
