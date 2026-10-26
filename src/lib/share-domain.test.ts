import { describe, it, expect } from "vitest";
import middleware from "../../middleware";

// Exercises the share-domain gate implemented by the generated Vercel Edge
// Middleware: only share paths and rendering assets pass on share.wuyaxu.com;
// everything else gets a 404. Other hosts are untouched.

const HOST = "share.wuyaxu.com";
const OTHER = "blog.wuyaxu.com";

function call(host: string, path: string) {
  return middleware(new Request(`https://${host}${path}`));
}

describe("share-domain middleware gate", () => {
  it("ignores requests on other hosts", () => {
    expect(call(OTHER, "/")).toBeUndefined();
    expect(call(OTHER, "/posts/foo")).toBeUndefined();
  });

  it("allows share posts and root attachments", () => {
    expect(call(HOST, "/share/2026-04-13-math-description")).toBeUndefined();
    expect(call(HOST, "/share/common-notes.txt")).toBeUndefined();
  });

  it("allows post-directory attachments (wildcard second segment)", () => {
    expect(call(HOST, "/2026-01-01-post/share/verify.py")).toBeUndefined();
    expect(call(HOST, "/2026-01-01-post/share/bundle.zip")).toBeUndefined();
  });

  it("allows the assets share pages need", () => {
    for (const p of [
      "/assets/fa/css/all.min.css",
      "/assets/cc/by.svg",
      "/assets/pseudo/pseudocode.min.js",
      "/_astro/bundle.css",
      "/_image?href=x",
      "/favicon.svg",
      "/opengraph.jpg",
    ]) {
      expect(call(HOST, p), p).toBeUndefined();
    }
  });

  it("returns 404 for main-site paths on the share host", async () => {
    for (const p of ["/", "/about", "/posts/foo", "/admin/stats", "/api/visit", "/sitemap-index.xml", "/robots.txt"]) {
      const res = call(HOST, p);
      expect(res, p).toBeInstanceOf(Response);
      expect(res!.status).toBe(404);
    }
  });

  it("returns 404 for lookalike or malformed paths", async () => {
    for (const p of ["/sharex", "/2026-01-01-x/share", "/foo/bar/share/baz"]) {
      const res = call(HOST, p);
      expect(res, p).toBeInstanceOf(Response);
      expect(res!.status).toBe(404);
    }
  });
});
