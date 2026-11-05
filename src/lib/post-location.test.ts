import { describe, expect, it } from "vitest";
import {
  isSharePost,
  isStandaloneShare,
  postSlug,
  postUrl,
} from "./post-location";

describe("post location", () => {
  it("derives sharing from the share/ collection prefix", () => {
    expect(isSharePost("my-post")).toBe(false);
    expect(isSharePost("share")).toBe(false);
    expect(isSharePost("share/my-post")).toBe(true);
    expect(isSharePost("nested/share/my-post")).toBe(false);
  });

  it("removes only the share/ prefix from public slugs", () => {
    expect(postSlug("my-post")).toBe("my-post");
    expect(postSlug("share/my-post")).toBe("my-post");
  });

  it("builds the matching public URL", () => {
    expect(postUrl({ id: "my-post" })).toBe("/posts/my-post");
    expect(postUrl({ id: "share/my-post" })).toBe("/share/my-post");
  });

  it("enables standalone only for posts in the share directory", () => {
    expect(isStandaloneShare({ id: "share/my-post", data: { standalone: true } })).toBe(true);
    expect(isStandaloneShare({ id: "my-post", data: { standalone: true } })).toBe(false);
    expect(isStandaloneShare({ id: "share/my-post", data: {} })).toBe(false);
  });
});
