(() => {
  "use strict";

  if (window.__chessiteChallengeNotifications) return;
  window.__chessiteChallengeNotifications = true;

  const style = document.createElement("style");
  style.textContent =
    ".chessite-challenge-toast{position:fixed;right:18px;bottom:18px;z-index:20000;width:min(330px,calc(100vw - 36px));background:#222427;border:1px solid #8ab4f8;padding:13px;color:#ededed;box-shadow:0 8px 28px #0008;opacity:1;transform:translateY(0);transition:opacity .25s,transform .25s}.chessite-challenge-toast.fade{opacity:0;transform:translateY(8px)}.chessite-challenge-toast strong{display:block;margin-bottom:5px}.chessite-challenge-toast .actions{display:flex;gap:7px;margin-top:10px}.chessite-challenge-toast button{padding:7px 11px;border:1px solid #8ab4f8;background:#8ab4f8;color:#17191d;font-weight:700;cursor:pointer}.chessite-challenge-toast button.secondary{background:#30343b;color:#ededed;border-color:#444a55}";
  document.head.appendChild(style);

  const seen = new Set();
  let busy = false;

  async function get(path) {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(data.error || "Request failed");
      error.status = response.status;
      throw error;
    }

    return data;
  }

  async function post(path) {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json"
      },
      body: "{}"
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Request failed");
    }

    return data;
  }

  function toast(challenge) {
    const box = document.createElement("div");
    box.className = "chessite-challenge-toast";

    const title = document.createElement("strong");
    title.textContent = challenge.fromUsername + " challenged you";

    const details = document.createElement("div");
    details.textContent =
      challenge.timeControl +
      " · " +
      (challenge.fen ===
      "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        ? "Standard position"
        : "Custom position");

    const actions = document.createElement("div");
    actions.className = "actions";

    const accept = document.createElement("button");
    accept.textContent = "Accept";

    const decline = document.createElement("button");
    decline.textContent = "Decline";
    decline.className = "secondary";

    accept.onclick = async () => {
      accept.disabled = true;
      decline.disabled = true;

      try {
        const result = await post("/api/challenges/" + challenge.id + "/accept");
        location.href = "/online.html?match=" + encodeURIComponent(result.match.id);
      } catch (error) {
        title.textContent = error.message;
        setTimeout(() => box.remove(), 1500);
      }
    };

    decline.onclick = async () => {
      accept.disabled = true;
      decline.disabled = true;

      try {
        await post("/api/challenges/" + challenge.id + "/decline");
        box.remove();
      } catch (error) {
        title.textContent = error.message;
      }
    };

    actions.append(accept, decline);
    box.append(title, details, actions);
    document.body.appendChild(box);

    setTimeout(() => {
      box.classList.add("fade");
      setTimeout(() => box.remove(), 280);
    }, 1500);
  }

  let polling = true;
  let pollTimer = null;

  function stopPolling() {
    polling = false;

    if (pollTimer !== null) {
      clearInterval(pollTimer);
    }
  }

  async function poll() {
    if (!polling || busy || document.hidden) return;

    busy = true;

    try {
      const session = await get("/api/auth/me");
      if (!session.user) return;

      const [inbox, outgoing] = await Promise.all([
        get("/api/challenges/inbox"),
        get("/api/challenges/outgoing")
      ]);

      for (const challenge of inbox.challenges || []) {
        if (seen.has(challenge.id)) continue;

        seen.add(challenge.id);
        toast(challenge);
      }

      const accepted = (outgoing.challenges || []).find(
        challenge => challenge.status === "accepted" && challenge.matchId
      );

      if (
        accepted &&
        new URLSearchParams(location.search).get("match") !== accepted.matchId
      ) {
        location.href =
          "/online.html?match=" + encodeURIComponent(accepted.matchId);
      }
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        stopPolling();
      }
    } finally {
      busy = false;
    }
  }

  poll();
  pollTimer = setInterval(poll, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) poll();
  });
})();
