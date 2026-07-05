export function getGeoFromHeaders(request: Request): { country: string; city: string } {
  // Cloudflare CDN passes geo via CF-IPCountry header (ISO 3166-1 alpha-2).
  // Vercel headers may contain URL-encoded values; Cloudflare headers may not.
  const country = request.headers.get("cf-ipcountry") || request.headers.get("x-vercel-ip-country") || "";
  const cityRaw = request.headers.get("cf-ipcity") || request.headers.get("x-vercel-ip-city") || "";
  let city = "";
  if (cityRaw) {
    // Some CDNs URL-encode city names, others don't. Try decoding first;
    // fall back to the raw value if it was already plain text.
    try {
      city = decodeURIComponent(cityRaw);
    } catch {
      city = cityRaw;
    }
  }
  return { country, city };
}

export async function resolveGeoFromAPI(ip: string): Promise<{ country: string; city: string }> {
  if (!ip || ip === "unknown" || ip.startsWith("127.") || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("172.16.")) {
    return { country: "", city: "" };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(
      `https://ip9.com.cn/get?ip=${encodeURIComponent(ip)}`,
      { signal: controller.signal },
    );
    clearTimeout(timeout);

    if (!res.ok) return { country: "", city: "" };

    const data = await res.json() as { ret?: number; data?: { country_code?: string; city?: string } };
    if (data.ret !== 200 || !data.data) return { country: "", city: "" };

    return {
      country: (data.data.country_code || "").toUpperCase(),
      city: data.data.city || "",
    };
  } catch {
    return { country: "", city: "" };
  }
}

export function getClientIP(request: Request): string {
  // Cloudflare CDN sets CF-Connecting-IP with the real visitor IP.
  // Vercel's x-real-ip / x-forwarded-for show Cloudflare edge IPs when behind CF.
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
