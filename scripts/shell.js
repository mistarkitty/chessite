// One sidebar for every page. Colors come from the saved theme (styles/theme.css).
(() => {
  const $ = (id) => document.getElementById(id);
  const items = [
    ["play", "♟", "Play", "openPlay"],
    ["games", "▤", "Games", "openGames"],
    ["published", "☁", "Published", "openPublished"],
    ["ongoing", "◉", "Watch", "openOngoing"],
    ["settings", "⚙", "Settings", "openProfile"],
  ];
  const path = location.pathname.replace(/\.html$/, "");
  let rail = document.querySelector("#home .dashboard-rail");
  const onIndex = !!rail;

  if (!onIndex) {
    rail = document.createElement("aside");
    rail.className = "dashboard-rail";
    rail.innerHTML =
      '<div class="rail-label">CHESSITE</div>' +
      items
        .map(([view, icon, label]) => {
          const href = view === "settings" ? "/profile.html" : "/?view=" + view;
          return `<a class="rail-link" data-view="${view}" href="${href}"><span>${icon}</span> ${label}</a>`;
        })
        .join("<!---->");
    document.body.prepend(rail);
  } else {
    // Move the home sidebar outside #home so it stays on every screen.
    // Moving (not copying) keeps the click handlers index.js already attached.
    document.querySelector(".topbar").after(rail);
    items.forEach(([view, , , id]) => ($(id).dataset.view = view));
  }
  document.body.classList.add("has-shell");

  const setActive = (view) =>
    rail.querySelectorAll(".rail-link").forEach((link) => {
      link.classList.toggle("active", link.dataset.view === view);
    });

  if (!onIndex) {
    // Don't let a stray sidebar click walk out of a live match or battle.
    rail.addEventListener("click", (event) => {
      if (!event.target.closest(".rail-link")) return;
      const live = ["gameView", "puzzleBattleView"].some(
        (id) => $(id) && !$(id).classList.contains("hidden")
      );
      if (live && !window.confirm("Leave this game?")) event.preventDefault();
    });
    setActive(path === "/profile" ? "settings" : path === "/online" ? "play" : "");
    return;
  }

  const screenViews = {
    home: "play",
    modes: "play",
    play: "play",
    review: "games",
    games: "games",
    published: "published",
    ongoing: "ongoing",
    spectate: "ongoing",
  };
  const sync = () => {
    const open = document.querySelector("main > .screen:not(.hidden)");
    if (open) setActive(screenViews[open.id] || "");
  };
  new MutationObserver(sync).observe(document.querySelector("main"), {
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  sync();

  // Leaving a board or a live stream from the sidebar needs cleanup first.
  rail.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest(".rail-link");
      if (!link) return;
      if ($("play") && !$("play").classList.contains("hidden")) {
        event.stopPropagation();
        if (!window.confirm("Leave this game?")) return;
        const view = link.dataset.view;
        location.href = view === "settings" ? "/profile.html" : "/?view=" + view;
      } else if ($("spectate") && !$("spectate").classList.contains("hidden")) {
        $("exitSpectate").click();
      }
    },
    true
  );

  // Arriving from another page's sidebar.
  const wanted = new URLSearchParams(location.search).get("view");
  const match = items.find(([view]) => view === wanted && view !== "settings");
  if (match) {
    $(match[3]).click();
    history.replaceState(null, "", location.pathname);
  }
})();
