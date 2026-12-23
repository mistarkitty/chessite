const API_ORIGIN = "https://chessite-api.mistarkitty.workers.dev";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

async function proxyApi(request) {
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search, API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete("host");

  let response;

  try {
    response = await fetch(upstream, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual"
    });
  } catch (error) {
    console.error("Chessite API upstream request failed:", error);
    return json({
      error: "The Chessite API server could not be reached. Please try again shortly."
    }, 502);
  }

  const contentType = response.headers.get("content-type") || "";

  if (request.method !== "OPTIONS" && !contentType.toLowerCase().includes("application/json")) {
    const raw = await response.text();
    console.error("Chessite API returned a non-JSON response:", {
      status: response.status,
      contentType,
      body: raw.slice(0, 500)
    });

    return json({
      error: "The Chessite API returned an invalid response.",
      upstreamStatus: response.status,
      upstreamContentType: contentType || "missing",
      upstreamResponse: raw.replace(/\\s+/g, " ").slice(0, 180)
    }, 502);
  }

  const outHeaders = new Headers(response.headers);
  outHeaders.delete("access-control-allow-origin");
  outHeaders.delete("access-control-allow-credentials");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: outHeaders
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      return proxyApi(request);
    }

    return env.ASSETS.fetch(request);
  }
};
