import type { APIRoute } from "astro";
import { recordVisit, detectBot } from "../../lib/visit";
import { getGeoFromHeaders, getClientIP, resolveGeoFromAPI } from "../../lib/geoip";
import { isTrackingEnabled } from "../../lib/db";
import { checkRateLimit } from "../../lib/ratelimit";
import { getCSTNow } from "../../lib/utils";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json().catch(() => ({}));
    const { path = "/", referer = "", language = "", screenSize = "" } = body;

    if (!(await isTrackingEnabled())) {
      return new Response(JSON.stringify({ ok: true, tracking: "disabled" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const ip = getClientIP(request);
    if (checkRateLimit(`visit:${ip}`, 60, 60_000)) {
      return new Response(JSON.stringify({ ok: false, error: "Too many requests" }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      });
    }

    const userAgent = request.headers.get("user-agent") || "";

    // Try external geolocation API first for accurate city data,
    // fall back to CDN headers if API fails or returns empty.
    let { country, city } = await resolveGeoFromAPI(ip);
    if (!country && !city) {
      ({ country, city } = getGeoFromHeaders(request));
    }

    const isBot = detectBot(userAgent) ? 1 : 0;

    const dedupKey = await hashDedup(ip + path);
    if (dedupCache.has(dedupKey)) {
      return new Response(JSON.stringify({ ok: true, dedup: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    dedupCache.set(dedupKey, Date.now());

    const ipHash = await hashIP(ip);

    await recordVisit({
      ip,
      ip_hash: ipHash,
      country,
      city,
      path,
      referer,
      user_agent: userAgent.slice(0, 512),
      language,
      screen_size: screenSize,
      is_bot: isBot,
      created_at: getCSTNow(),
    });

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Internal error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

const dedupCache = new Map<string, number>();
const DEDUP_WINDOW_MS = 600_000; // 10 minutes

setInterval(() => {
  const now = Date.now();
  for (const [key, ts] of dedupCache) {
    if (now - ts > DEDUP_WINDOW_MS) dedupCache.delete(key);
  }
}, 300_000);

async function hashDedup(input: string): Promise<string> {
  const encKey = import.meta.env.ENCRYPTION_KEY;
  if (!encKey) return input;
  const encoder = new TextEncoder();
  const data = encoder.encode(input + encKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashIP(ip: string): Promise<string> {
  const encoder = new TextEncoder();
  const encKey = import.meta.env.ENCRYPTION_KEY;
  if (!encKey) throw new Error("ENCRYPTION_KEY environment variable is required for visitor tracking");
  const data = encoder.encode(ip + encKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
