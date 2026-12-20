export async function onRequest({ request, env }) {
  if (!env.CHESSITE_API_ORIGIN) {
    return Response.json({ error: "Ranked API is not configured on this Pages project." }, { status: 503 });
  }
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search, env.CHESSITE_API_ORIGIN);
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
