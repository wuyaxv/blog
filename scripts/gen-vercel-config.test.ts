import { describe, it, expect } from "vitest";
import {
  buildShareRewrites,
  generateVercelConfig,
  pathPatternToRegex,
} from "./gen-vercel-config.js";

const SHARE_URL = "https://share.wuyaxu.com";

function matcherFor(share: { url?: string; paths?: string[] }): (path: string) => boolean {
  const [rule] = buildShareRewrites(share);
  const re = new RegExp(`^${rule.source}$`);
  return (path: string) => re.test(path);
}

describe("pathPatternToRegex", () => {
  it("converts prefixes and wildcard segments", () => {
    expect(pathPatternToRegex("/share/")).toBe("share/");
    expect(pathPatternToRegex("/*/share/")).toBe("[^/]+/share/");
    expect(pathPatternToRegex("/share/*")).toBe("share/");
  });
});

describe("buildShareRewrites", () => {
  it("emits no rewrite when share.url is empty", () => {
    expect(buildShareRewrites(undefined)).toEqual([]);
    expect(buildShareRewrites({ url: "" })).toEqual([]);
  });

  it("emits a host-conditional rewrite when share.url is set", () => {
    const [rule] = buildShareRewrites({ url: SHARE_URL });
    expect(rule.has).toEqual([{ type: "header", key: "host", value: "share.wuyaxu.com" }]);
    expect(rule.destination).toBe("/__share_not_found__");
  });

  it("allows configured paths and required assets, blocks the rest", () => {
    const blocked = matcherFor({ url: SHARE_URL, paths: ["/share/", "/*/share/"] });
    expect(blocked("/share/foo")).toBe(false);
    expect(blocked("/share/file.txt")).toBe(false);
    expect(blocked("/2026-01-01-post/share/verify.py")).toBe(false);
    expect(blocked("/assets/cc/by.svg")).toBe(false);
    expect(blocked("/_astro/x.css")).toBe(false);
    expect(blocked("/favicon.svg")).toBe(false);
    expect(blocked("/")).toBe(true);
    expect(blocked("/posts/foo")).toBe(true);
    expect(blocked("/about")).toBe(true);
    expect(blocked("/api/visit")).toBe(true);
  });

  it("honours custom paths", () => {
    const blocked = matcherFor({ url: SHARE_URL, paths: ["/notes/"] });
    expect(blocked("/notes/foo")).toBe(false);
    expect(blocked("/share/foo")).toBe(true); // default share prefix no longer allowed
    expect(blocked("/assets/cc/by.svg")).toBe(false); // assets still allowed
  });
});

describe("generateVercelConfig", () => {
  it("preserves the static base and injects rewrites only when configured", () => {
    const base = { buildCommand: "npm run build", headers: [{ source: "/(.*)" }] };
    const withShare = generateVercelConfig({ base, share: { url: SHARE_URL } });
    expect(withShare.buildCommand).toBe("npm run build");
    expect(withShare.headers).toEqual(base.headers);
    expect(withShare.rewrites).toHaveLength(1);

    const without = generateVercelConfig({ base: { ...base, rewrites: [] }, share: { url: "" } });
    expect("rewrites" in without).toBe(false);
  });
});
