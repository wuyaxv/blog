import { createHash, timingSafeEqual } from "node:crypto";
import { checkRateLimit } from "./ratelimit";

const ADMIN_PASSWORD = import.meta.env.ADMIN_PASSWORD;
const ADMIN_HASH = ADMIN_PASSWORD
  ? createHash("sha256").update(ADMIN_PASSWORD).digest("hex")
  : null;

export function verifyRequest(request: Request): boolean {
  if (!ADMIN_HASH) return false;

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
  if (checkRateLimit(`auth:${ip}`, 10, 60_000)) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return false;

  const token = authHeader.slice(7);
  if (token.length !== ADMIN_HASH.length) return false;
  // Constant-time comparison: a bearer token must never leak its prefix
  // through comparison timing.
  return timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_HASH));
}

export function isAuthConfigured(): boolean {
  return ADMIN_HASH !== null;
}
