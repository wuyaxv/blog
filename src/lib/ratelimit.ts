// In-memory rate limiter. Resets on cold start.

const store = new Map<string, { count: number; resetAt: number }>();

/**
 * Returns `true` if the identifier has exceeded the limit
 * within the given time window (in ms).
 *
 * Example: block after 100 requests per 60s window.
 */
export function checkRateLimit(
  identifier: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const entry = store.get(identifier);

  if (!entry || now > entry.resetAt) {
    store.set(identifier, { count: 1, resetAt: now + windowMs });
    return false;
  }

  entry.count++;
  return entry.count > maxRequests;
}

// Clean up stale entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}, 300_000); // every 5 minutes
