import { describe, it, expect } from "vitest";
import { postLang, basePostId, buildMirrorMap, postKey } from "./post-lang";

type Lang = "zh" | "en";
type Collection = "blog" | "share";

function post(id: string, lang?: Lang, collection: Collection = "blog") {
  return { id, collection, data: { lang } };
}

function key(id: string, collection: Collection = "blog") {
  return `${collection}:${id}`;
}

describe("postLang", () => {
  it("defaults to zh when lang is omitted", () => {
    expect(postLang(post("2026-05-16-hello-world"))).toBe("zh");
  });

  it("reads the explicit lang field", () => {
    expect(postLang(post("2026-05-16-hello-world-en", "en"))).toBe("en");
    expect(postLang(post("2026-05-16-hello-world", "zh"))).toBe("zh");
  });
});

describe("postKey", () => {
  it("qualifies identical filenames by collection", () => {
    expect(postKey(post("my-post", "zh", "blog"))).toBe("blog:my-post");
    expect(postKey(post("my-post", "zh", "share"))).toBe("share:my-post");
  });
});

describe("basePostId", () => {
  it("strips the -en suffix from English posts", () => {
    expect(basePostId(post("2026-05-16-hello-world-en", "en"))).toBe(
      "2026-05-16-hello-world",
    );
  });

  it("keeps Chinese post ids unchanged", () => {
    expect(basePostId(post("2026-05-16-hello-world", "zh"))).toBe(
      "2026-05-16-hello-world",
    );
  });

  it("keeps a Chinese id ending in -en unchanged (lang wins over name)", () => {
    expect(basePostId(post("2026-05-16-my-en", "zh"))).toBe("2026-05-16-my-en");
  });

  it("uses the same base id in the independent share collection", () => {
    expect(basePostId(post("2026-05-16-hello-world", "zh", "share"))).toBe(
      "2026-05-16-hello-world",
    );
    expect(basePostId(post("2026-05-16-hello-world-en", "en", "share"))).toBe(
      "2026-05-16-hello-world",
    );
  });
});

describe("buildMirrorMap", () => {
  it("pairs a zh post with its -en mirror in both directions", () => {
    const map = buildMirrorMap([
      post("2026-05-16-hello-world", "zh"),
      post("2026-05-16-hello-world-en", "en"),
    ]);
    expect(map.get(key("2026-05-16-hello-world"))).toBe(
      key("2026-05-16-hello-world-en"),
    );
    expect(map.get(key("2026-05-16-hello-world-en"))).toBe(key("2026-05-16-hello-world"));
  });

  it("pairs a zh post without an explicit lang field", () => {
    const map = buildMirrorMap([
      post("2026-05-16-hello-world"),
      post("2026-05-16-hello-world-en", "en"),
    ]);
    expect(map.size).toBe(2);
  });

  it("leaves unpaired posts out of the map", () => {
    const map = buildMirrorMap([
      post("2026-05-16-hello-world", "zh"),
      post("2026-05-17-english-only-en", "en"),
    ]);
    expect(map.size).toBe(0);
    expect(map.has(key("2026-05-16-hello-world"))).toBe(false);
    expect(map.has(key("2026-05-17-english-only-en"))).toBe(false);
  });

  it("does not pair two posts of the same language", () => {
    const map = buildMirrorMap([
      post("2026-05-16-hello-world", "zh"),
      post("2026-05-16-hello-world", "zh"),
    ]);
    expect(map.size).toBe(0);
  });

  it("treats a Chinese post named ...-en as Chinese (lang wins over name)", () => {
    const tricky = buildMirrorMap([
      post("2026-05-16-my-en", "zh"),
      post("2026-05-16-my-en-en", "en"),
    ]);
    expect(tricky.get(key("2026-05-16-my-en"))).toBe(key("2026-05-16-my-en-en"));
    expect(tricky.get(key("2026-05-16-my-en-en"))).toBe(key("2026-05-16-my-en"));
  });

  it("pairs mirrors within share and across collection boundaries", () => {
    const map = buildMirrorMap([
      post("2026-05-16-a", "zh", "share"),
      post("2026-05-16-a-en", "en", "share"),
      post("2026-05-17-b", "zh", "blog"),
      post("2026-05-17-b-en", "en", "share"),
    ]);
    expect(map.get(key("2026-05-16-a", "share"))).toBe(key("2026-05-16-a-en", "share"));
    expect(map.get(key("2026-05-16-a-en", "share"))).toBe(key("2026-05-16-a", "share"));
    expect(map.get(key("2026-05-17-b"))).toBe(key("2026-05-17-b-en", "share"));
    expect(map.get(key("2026-05-17-b-en", "share"))).toBe(key("2026-05-17-b"));
  });

  it("handles multiple independent pairs plus singletons", () => {
    const map = buildMirrorMap([
      post("2026-05-16-a", "zh"),
      post("2026-05-16-a-en", "en"),
      post("2026-05-17-b", "zh"),
      post("2026-05-18-c-en", "en"),
      post("2026-05-19-d", "zh"),
      post("2026-05-19-d-en", "en"),
    ]);
    expect(map.size).toBe(4);
    expect(map.get(key("2026-05-16-a"))).toBe(key("2026-05-16-a-en"));
    expect(map.get(key("2026-05-19-d-en"))).toBe(key("2026-05-19-d"));
    expect(map.has(key("2026-05-17-b"))).toBe(false);
    expect(map.has(key("2026-05-18-c-en"))).toBe(false);
  });
});
