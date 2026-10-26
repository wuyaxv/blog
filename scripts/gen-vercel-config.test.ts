import { describe, it, expect } from "vitest";
import { buildMiddlewareSource, generateVercelConfig } from "./gen-vercel-config.js";

const SHARE_URL = "https://share.wuyaxu.com";

describe("buildMiddlewareSource", () => {
  it("embeds the configured host and default paths", () => {
    const src = buildMiddlewareSource({ url: SHARE_URL });
    expect(src).toContain('const SHARE_HOST = "share.wuyaxu.com"');
    expect(src).toContain('"/share/"');
    expect(src).toContain('"/assets/"');
    expect(src).toContain('"/_astro/"');
  });

  it("disables the gate when share.url is empty", () => {
    const src = buildMiddlewareSource(undefined);
    expect(src).toContain('const SHARE_HOST = ""');
    expect(src).toContain("if (!SHARE_HOST || url.hostname !== SHARE_HOST)");
  });

  it("honours custom paths", () => {
    const src = buildMiddlewareSource({ url: SHARE_URL, paths: ["/notes/"] });
    expect(src).toContain('const CONTENT_PREFIXES = ["/notes/"]');
  });
});

describe("generateVercelConfig", () => {
  it("preserves the static base and emits no rewrites", () => {
    const base = { buildCommand: "npm run build", headers: [{ source: "/(.*)" }], rewrites: [{ source: "/old" }] };
    const out = generateVercelConfig({ base, share: { url: SHARE_URL } });
    expect(out.buildCommand).toBe("npm run build");
    expect(out.headers).toEqual(base.headers);
    expect("rewrites" in out).toBe(false);
  });
});
