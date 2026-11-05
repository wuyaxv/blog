import { describe, it, expect } from "vitest";
import { postLang, basePostId, buildMirrorMap } from "./post-lang";

type Lang = "zh" | "en";

function post(id: string, lang?: Lang) {
  return { id, data: { lang } };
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

  it("ignores the share directory when computing the base id", () => {
    expect(basePostId(post("share/2026-05-16-hello-world", "zh"))).toBe(
      "2026-05-16-hello-world",
    );
    expect(basePostId(post("share/2026-05-16-hello-world-en", "en"))).toBe(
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
    expect(map.get("2026-05-16-hello-world")).toBe(
      "2026-05-16-hello-world-en",
    );
    expect(map.get("2026-05-16-hello-world-en")).toBe("2026-05-16-hello-world");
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
    expect(map.has("2026-05-16-hello-world")).toBe(false);
    expect(map.has("2026-05-17-english-only-en")).toBe(false);
  });

  it("does not pair two posts of the same language", () => {
    const map = buildMirrorMap([
      post("2026-05-16-hello-world", "zh"),
      post("2026-05-16-hello-world", "zh"),
    ]);
    expect(map.size).toBe(0);
  });

  it("treats a Chinese post named ...-en as Chinese (lang wins over name)", () => {
    // zh post "...-my-en" keeps its id as base, so its en mirror is "...-my-en-en"
    const tricky = buildMirrorMap([
      post("2026-05-16-my-en", "zh"),
      post("2026-05-16-my-en-en", "en"),
    ]);
    expect(tricky.get("2026-05-16-my-en")).toBe("2026-05-16-my-en-en");
    expect(tricky.get("2026-05-16-my-en-en")).toBe("2026-05-16-my-en");
  });

  it("pairs mirrors inside the share directory and across visibility boundaries", () => {
    const map = buildMirrorMap([
      post("share/2026-05-16-a", "zh"),
      post("share/2026-05-16-a-en", "en"),
      post("2026-05-17-b", "zh"),
      post("share/2026-05-17-b-en", "en"),
    ]);
    expect(map.get("share/2026-05-16-a")).toBe("share/2026-05-16-a-en");
    expect(map.get("share/2026-05-16-a-en")).toBe("share/2026-05-16-a");
    expect(map.get("2026-05-17-b")).toBe("share/2026-05-17-b-en");
    expect(map.get("share/2026-05-17-b-en")).toBe("2026-05-17-b");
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
    expect(map.get("2026-05-16-a")).toBe("2026-05-16-a-en");
    expect(map.get("2026-05-19-d-en")).toBe("2026-05-19-d");
    expect(map.has("2026-05-17-b")).toBe(false);
    expect(map.has("2026-05-18-c-en")).toBe(false);
  });
});
