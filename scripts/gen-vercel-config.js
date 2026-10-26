import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import { pathToFileURL } from "node:url";

// ── Vercel config generator ────────────────────────────────────────────────
//
// vercel.json's static parts (buildCommand/installCommand/headers) are kept
// as-is; the `rewrites` array is regenerated from config.yaml's `share`
// section so the share-domain isolation rule follows configuration instead
// of being hardcoded.
//
// share.url set   → emit a Host-conditional rewrite that lets only the
//                   configured content paths (plus rendering assets) through
//                   on that domain; everything else 404s.
// share.url empty → emit no rewrites (feature off).
//
// Run via `npm run gen-vercel` (also part of `npm run build`).

const STATIC_ASSET_PREFIXES = [
  "assets/", // icons, pseudocode renderer, etc.
  "_astro/", // bundled css/js and optimized images
  "_image", // image optimizer endpoint (dev/SSR)
  "favicon\\.svg",
  "opengraph\\.jpg",
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * @typedef {{ url?: string, paths?: string[] }} ShareSection
 */

/**
 * Turn a config path pattern into a regex alternative matched right after the
 * leading "/". Supported forms: "/prefix/" (path prefix), a single "*" path
 * segment as wildcard, and a trailing "/*" (equivalent to a trailing "/").
 * @param {string} pattern
 * @returns {string}
 */
export function pathPatternToRegex(pattern) {
  let p = String(pattern).trim();
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.endsWith("*")) p = p.slice(0, -1); // "/share/*" → "/share/"
  const endsWithSlash = p.endsWith("/");
  const segments = p.split("/").filter(Boolean);
  if (segments.length === 0) return ""; // "/" alone: not a useful rule
  const body = segments
    .map((seg) => (seg === "*" ? "[^/]+" : escapeRegex(seg)))
    .join("/");
  return body + (endsWithSlash ? "/" : "");
}

/**
 * @param {ShareSection | undefined} share
 */
export function buildShareRewrites(share) {
  const url = (share?.url ?? "").trim().replace(/\/+$/, "");
  if (!url) return [];
  const host = new URL(url).host;
  const configured = Array.isArray(share?.paths) && share.paths.length > 0
    ? share.paths
    : ["/share/", "/*/share/"];
  const alternatives = [
    ...configured.map(pathPatternToRegex).filter(Boolean),
    // already regex literals, must not be escaped again
    ...STATIC_ASSET_PREFIXES,
  ];
  return [
    {
      source: `/((?!${alternatives.join("|")}).*)`,
      has: [{ type: "header", key: "host", value: host }],
      destination: "/__share_not_found__",
    },
  ];
}

/**
 * @param {{ base?: Record<string, any>, share?: ShareSection }} options
 * @returns {Record<string, any>}
 */
export function generateVercelConfig({ base = {}, share } = {}) {
  const out = { ...base };
  const rewrites = buildShareRewrites(share);
  if (rewrites.length > 0) out.rewrites = rewrites;
  else delete out.rewrites;
  return out;
}

// ── CLI ────────────────────────────────────────────────────────────────────

const DEFAULT_BASE = {
  buildCommand: "npm run build",
  installCommand: "npm install",
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

function main() {
  let base = DEFAULT_BASE;
  if (existsSync("vercel.json")) {
    try {
      const current = JSON.parse(readFileSync("vercel.json", "utf-8"));
      base = {
        ...current,
        buildCommand: current.buildCommand ?? DEFAULT_BASE.buildCommand,
        installCommand: current.installCommand ?? DEFAULT_BASE.installCommand,
        headers: current.headers ?? DEFAULT_BASE.headers,
      };
    } catch {
      console.warn("[gen-vercel] vercel.json unreadable, using defaults");
    }
  }
  const appConfig = parse(readFileSync("config.yaml", "utf-8"));
  const next = generateVercelConfig({ base, share: appConfig.share });
  writeFileSync("vercel.json", `${JSON.stringify(next, null, 2)}\n`);
  console.log(
    appConfig.share?.url
      ? `vercel.json written: ${appConfig.share.url} restricted to configured share paths`
      : "vercel.json written: no share-domain restriction (share.url empty)",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
