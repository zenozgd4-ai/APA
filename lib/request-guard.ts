const hits = new Map<string, number[]>();

export function refuseCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "cross-site request refused" }, { status: 403 });
  }
  return null;
}

export function rateLimit(request: Request, limit = 20, windowMs = 60_000): Response | null {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    return Response.json({ error: "rate limited" }, { status: 429 });
  }
  recent.push(now);
  hits.set(ip, recent);
  return null;
}

export async function readJsonBody<T>(request: Request, maxBytes = 80_000): Promise<T> {
  const text = await request.text();
  if (text.length > maxBytes) {
    throw new Error("payload too large");
  }
  return JSON.parse(text) as T;
}
