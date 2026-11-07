import { describe, expect, it } from "vitest";
import {
  isSharePost,
  isStandaloneShare,
  postIndexHref,
  postSlug,
  postUrl,
} from "./post-location";

describe("post location", () => {
  it("derives sharing from the collection, not the filename", () => {
    expect(isSharePost({ id: "my-post", collection: "blog" })).toBe(false);
    expect(isSharePost({ id: "my-post", collection: "share" })).toBe(true);
    expect(isSharePost({ id: "share" })).toBe(false);
    expect(isSharePost({ id: "share/my-post" })).toBe(false);
  });

  it("uses the filename id as the public slug in both collections", () => {
    expect(postSlug({ id: "my-post", collection: "blog" })).toBe("my-post");
    expect(postSlug({ id: "my-post", collection: "share" })).toBe("my-post");
  });

  it("builds matching public URLs even for identical ids", () => {
    expect(postUrl({ id: "my-post", collection: "blog" })).toBe("/posts/my-post");
    expect(postUrl({ id: "my-post", collection: "share" })).toBe("/share/my-post");
  });

  it("uses the normal post URL on the homepage when redirect is absent", () => {
    expect(postIndexHref({ id: "my-post", data: {} })).toBe("/posts/my-post");
  });

  it("uses absolute and root-relative redirects on the homepage", () => {
    expect(postIndexHref({
      id: "my-post",
      data: { redirect: "https://example.com/target" },
    })).toBe("https://example.com/target");
    expect(postIndexHref({
      id: "my-post",
      data: { redirect: "/about" },
    })).toBe("/about");
  });

  it("trims redirect and falls back when it contains only whitespace", () => {
    expect(postIndexHref({
      id: "my-post",
      data: { redirect: "  https://example.com/target  " },
    })).toBe("https://example.com/target");
    expect(postIndexHref({ id: "my-post", data: { redirect: "   " } })).toBe("/posts/my-post");
  });

  it("enables standalone only for the share collection", () => {
    expect(isStandaloneShare({ id: "my-post", collection: "share", data: { standalone: true } })).toBe(true);
    expect(isStandaloneShare({ id: "my-post", collection: "blog", data: { standalone: true } })).toBe(false);
    expect(isStandaloneShare({ id: "my-post", collection: "share", data: {} })).toBe(false);
  });
});
