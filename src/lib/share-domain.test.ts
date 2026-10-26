import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// Guards the share-domain isolation rule in vercel.json: on share.wuyaxu.com
// only share paths and the assets needed to render them may pass; everything
// else is rewritten to a nonexistent path so Vercel returns a real 404.

const config = JSON.parse(readFileSync("vercel.json", "utf-8"));
const rules: any[] = config.rewrites ?? [];

const rule = rules.find(
  (r) =>
    r.has?.some((h: any) => h.key === "host" && h.value === "share.wuyaxu.com"),
);

const source: string = rule?.source ?? "";
const matcher = source ? new RegExp(`^${source}$`) : null;
const blocked = (path: string) => matcher!.test(path);

describe("share domain rewrite rule", () => {
  it("exists, targets the share host, and rewrites to a 404 destination", () => {
    expect(rule).toBeTruthy();
    expect(rule.destination).toBe("/__share_not_found__");
  });

  it("allows share posts and root attachments", () => {
    expect(blocked("/share/2026-04-13-math-description")).toBe(false);
    expect(blocked("/share/common-notes.txt")).toBe(false);
  });

  it("allows post-directory attachments", () => {
    expect(blocked("/2026-01-01-post/share/verify.py")).toBe(false);
    expect(blocked("/2026-01-01-post/share/bundle.zip")).toBe(false);
  });

  it("allows the assets share pages need (css/js/icons/images)", () => {
    expect(blocked("/assets/fa/css/all.min.css")).toBe(false);
    expect(blocked("/assets/cc/by.svg")).toBe(false);
    expect(blocked("/assets/pseudo/pseudocode.min.js")).toBe(false);
    expect(blocked("/_astro/bundle.css")).toBe(false);
    expect(blocked("/_image?href=x")).toBe(false);
    expect(blocked("/favicon.svg")).toBe(false);
    expect(blocked("/opengraph.jpg")).toBe(false);
  });

  it("blocks everything else: home, posts, about, admin, api, sitemap", () => {
    for (const p of [
      "/",
      "/posts/2026-05-16-hello-world-en",
      "/about",
      "/admin/stats",
      "/api/visit",
      "/sitemap-index.xml",
      "/robots.txt",
    ]) {
      expect(blocked(p), p).toBe(true);
    }
  });

  it("blocks lookalike and malformed paths", () => {
    expect(blocked("/sharex")).toBe(true); // not a /share/ path
    expect(blocked("/2026-01-01-x/share")).toBe(true); // no filename
    expect(blocked("/foo/bar/share/baz")).toBe(true); // nested dirs unsupported
  });
});
