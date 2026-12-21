const API_ORIGIN = "https://chessite-api.mistarkitty.workers.dev";

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search, API_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete("host");
  const response = await fetch(upstream, {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual"
  });
  const outHeaders = new Headers(response.headers);
  outHeaders.delete("access-control-allow-origin");
  outHeaders.delete("access-control-allow-credentials");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: outHeaders });
}
