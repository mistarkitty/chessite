(() => {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) {
    location.replace("/");
    return;
  }
  location.replace("/?public=" + encodeURIComponent(id));
})();
