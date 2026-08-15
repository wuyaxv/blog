import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { toHast } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";
import { VFile } from "vfile";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Root } from "mdast";
import { remarkPostImages } from "./post-image";

let dir: string;
const POST = "2026-05-16-hello-world-en";
let postPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "post-image-"));
  postPath = join(dir, `${POST}.md`);
  writeFileSync(postPath, "");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function touch(rel: string) {
  const p = join(dir, rel);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, "");
}

function render(markdown: string): string {
  const processor = unified().use(remarkParse).use(remarkPostImages);
  const file = new VFile({ path: postPath });
  const tree = processor.runSync(processor.parse(markdown), file);
  return toHtml(toHast(tree as Root));
}

describe("remarkPostImages — bare filename resolution", () => {
  it("resolves a bare filename to the post asset directory when present", () => {
    touch(`${POST}/hello.jpg`);
    const html = render("![x](hello.jpg)");
    expect(html).toContain(`<img src="./${POST}/hello.jpg"`);
  });

  it("falls back to the file sitting next to the post", () => {
    touch("hello.jpg");
    const html = render("![x](hello.jpg)");
    expect(html).toContain('<img src="./hello.jpg"');
    expect(html).not.toContain(POST);
  });

  it("prefers the asset directory over the sibling file", () => {
    touch(`${POST}/hello.jpg`);
    touch("hello.jpg");
    const html = render("![x](hello.jpg)");
    expect(html).toContain(`<img src="./${POST}/hello.jpg"`);
  });
});

describe("remarkPostImages — dark-mode variants", () => {
  it("emits a theme-image pair when a -dark variant exists", () => {
    touch(`${POST}/hello.jpg`);
    touch(`${POST}/hello-dark.jpg`);
    const html = render("![x](hello.jpg)");
    expect(html).toContain('<span class="theme-image">');
    expect(html).toContain(`src="./${POST}/hello.jpg"`);
    expect(html).toContain(`src="./${POST}/hello-dark.jpg"`);
    expect(html).toContain('class="theme-light"');
    expect(html).toContain('class="theme-dark"');
    expect(html.match(/<img/g)).toHaveLength(2);
  });

  it("keeps a single image when no -dark variant exists", () => {
    touch(`${POST}/hello.jpg`);
    const html = render("![x](hello.jpg)");
    expect(html).not.toContain("theme-image");
    expect(html.match(/<img/g)).toHaveLength(1);
  });

  it("detects -dark variants for explicit relative paths too", () => {
    touch(`${POST}/a.png`);
    touch(`${POST}/a-dark.png`);
    const html = render(`![x](./${POST}/a.png)`);
    expect(html).toContain('<span class="theme-image">');
    expect(html).toContain(`src="./${POST}/a-dark.png"`);
  });

  it("preserves the alt text on both halves", () => {
    touch(`${POST}/hello.jpg`);
    touch(`${POST}/hello-dark.jpg`);
    const html = render("![说明](hello.jpg)");
    expect(html.match(/alt="说明"/g)).toHaveLength(2);
  });
});

describe("remarkPostImages — skipped URLs", () => {
  it.each([
    "https://example.com/a.png",
    "//cdn.example.com/a.png",
    "/static/a.png",
    "data:image/png;base64,AAA",
  ])("leaves %s untouched", (url) => {
    const html = render(`![x](${url})`);
    expect(html).toContain(`src="${url}"`);
    expect(html).not.toContain("theme-image");
  });
});

describe("remarkPostImages — idempotency", () => {
  it("does not double-wrap when run twice (MDX runs plugins twice)", () => {
    touch(`${POST}/hello.jpg`);
    touch(`${POST}/hello-dark.jpg`);
    const processor = unified().use(remarkParse).use(remarkPostImages).use(remarkPostImages);
    const file = new VFile({ path: postPath });
    const tree = processor.runSync(processor.parse("![x](hello.jpg)"), file);
    const html = toHtml(toHast(tree as Root));
    expect(html.match(/<img/g)).toHaveLength(2);
    expect(html.match(/theme-image/g)).toHaveLength(1);
  });
});
