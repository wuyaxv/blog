import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import {
  buildPostStatuses,
  classifyRef,
  resolveFileRef,
  resolvePostRef,
  buildShareManifest,
  contentHeaders,
  remarkPostLinks,
} from "./share";

// ── Fixture blog root ──────────────────────────────────────────────────────

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "share-test-"));
  const post = (name: string, fm: string, body: string) =>
    writeFileSync(join(root, `${name}.md`), `---\n${fm}\n---\n\n${body}\n`);

  post(
    "2026-01-01-pub",
    'title: Pub\ndate: 2026-01-01\ntag: tech\nexcerpt: x\nstatus: publish',
    [
      "Links: [shared](2026-01-02-shared), [published](2026-01-04-other-pub),",
      "[code](impl.py), [root file](common.txt), [draft](2026-01-03-draft),",
      "[missing](nope.py), [external](https://example.com), [anchor](#sec),",
      "and a ref-style [定理引用][2026-01-02-shared] link.",
    ].join(" "),
  );
  post("2026-01-02-shared", 'title: Shared\ndate: 2026-01-02\ntag: tech\nexcerpt: x\nstatus: share', "Shared body.");
  post("2026-01-03-draft", 'title: Draft\ndate: 2026-01-03\ntag: tech\nexcerpt: x\nstatus: draft', "Draft links [s](secret.py).");
  post("2026-01-04-other-pub", 'title: Other\ndate: 2026-01-04\ntag: tech\nexcerpt: x', "No status → publish default.");

  mkdirSync(join(root, "2026-01-01-pub"));
  writeFileSync(join(root, "2026-01-01-pub", "impl.py"), "print('hi')\n");
  mkdirSync(join(root, "2026-01-03-draft"));
  writeFileSync(join(root, "2026-01-03-draft", "secret.py"), "secret\n");
  writeFileSync(join(root, "common.txt"), "shared file\n");
  writeFileSync(join(root, "orphan.py"), "never referenced\n");
  writeFileSync(join(root, "bundle.zip"), "PK\x03\x04 fake\n");
});

// ── classifyRef ────────────────────────────────────────────────────────────

describe("classifyRef", () => {
  it("classifies bare slugs as posts and names with extensions as files", () => {
    expect(classifyRef("2026-01-02-shared")).toEqual({ kind: "post", name: "2026-01-02-shared" });
    expect(classifyRef("impl.py")).toEqual({ kind: "file", name: "impl.py" });
    expect(classifyRef("./impl.py")).toEqual({ kind: "file", name: "impl.py" });
  });

  it("rejects anything that is not a bare name", () => {
    for (const bad of [
      "../evil.py", "a/b.py", "a\\b.py", "..", ".", ".env",
      "https://example.com/x.py", "//cdn/x.py", "#anchor", "?q=1", "",
      "/abs/path.py",
    ]) {
      expect(classifyRef(bad), bad).toBeNull();
    }
  });
});

// ── statuses / resolution ──────────────────────────────────────────────────

describe("buildPostStatuses", () => {
  it("reads status from frontmatter with publish as default", () => {
    const s = buildPostStatuses(root);
    expect(s.get("2026-01-01-pub")).toBe("publish");
    expect(s.get("2026-01-02-shared")).toBe("share");
    expect(s.get("2026-01-03-draft")).toBe("draft");
    expect(s.get("2026-01-04-other-pub")).toBe("publish");
  });
});

describe("resolvePostRef", () => {
  it("maps publish → /posts, share → /share (always relative)", () => {
    const s = buildPostStatuses(root);
    expect(resolvePostRef("2026-01-01-pub", s)?.url).toBe("/posts/2026-01-01-pub");
    expect(resolvePostRef("2026-01-02-shared", s)?.url).toBe("/share/2026-01-02-shared");
  });
  it("rejects drafts and unknown slugs", () => {
    const s = buildPostStatuses(root);
    expect(resolvePostRef("2026-01-03-draft", s)).toBeNull();
    expect(resolvePostRef("no-such-post", s)).toBeNull();
  });
});

describe("resolveFileRef", () => {
  it("prefers the post asset dir over the blog root", () => {
    expect(resolveFileRef("2026-01-01-pub", "impl.py", root)?.route).toBe("2026-01-01-pub/share/impl.py");
    expect(resolveFileRef("2026-01-01-pub", "common.txt", root)?.route).toBe("share/common.txt");
    expect(resolveFileRef("2026-01-01-pub", "nope.py", root)).toBeNull();
  });
});

// ── manifest (allowlist) ───────────────────────────────────────────────────

describe("buildShareManifest", () => {
  it("allowlists only referenced files", () => {
    const manifest = buildShareManifest(root);
    expect(manifest.rootFiles.map((f) => f.name)).toEqual(["common.txt"]);
    expect(manifest.postFiles.map((f) => `${f.postSlug}/${f.name}`)).toEqual(["2026-01-01-pub/impl.py"]);
  });

  it("never serves unreferenced or draft-owned files", () => {
    const manifest = buildShareManifest(root);
    const all = [...manifest.rootFiles, ...manifest.postFiles].map((f) => f.name);
    expect(all).not.toContain("orphan.py");
    expect(all).not.toContain("secret.py");
  });

  it("warns about missing files", () => {
    const manifest = buildShareManifest(root);
    expect(manifest.warnings.some((w) => w.includes("nope.py"))).toBe(true);
  });
});

// ── content headers ────────────────────────────────────────────────────────

describe("contentHeaders", () => {
  it("serves code/text inline as plain text", () => {
    expect(contentHeaders("impl.py")["Content-Type"]).toBe("text/plain; charset=utf-8");
    expect(contentHeaders("notes.md")["Content-Type"]).toContain("text/plain");
  });
  it("serves html as plain text (no same-origin markup execution)", () => {
    expect(contentHeaders("x.html")["Content-Type"]).toContain("text/plain");
  });
  it("downloads everything else", () => {
    const h = contentHeaders("bundle.zip");
    expect(h["Content-Type"]).toBe("application/octet-stream");
    expect(h["Content-Disposition"]).toContain("attachment");
    expect(h["Content-Disposition"]).toContain("bundle.zip");
  });
});

// ── remark plugin ──────────────────────────────────────────────────────────

function render(md: string, slug = "2026-01-01-pub"): string {
  const statuses = buildPostStatuses(root);
  const processor = unified()
    .use(remarkParse)
    .use(remarkPostLinks, { statuses, root })
    .use(remarkRehype);
  const tree = processor.runSync(processor.parse(md), { basename: `${slug}.md` } as any);
  return toHtml(tree as any);
}

describe("remarkPostLinks", () => {
  it("rewrites inline links to share and publish posts", () => {
    const html = render("[a](2026-01-02-shared) and [b](2026-01-04-other-pub)");
    expect(html).toContain('href="/share/2026-01-02-shared"');
    expect(html).toContain('href="/posts/2026-01-04-other-pub"');
  });

  it("opens share posts in a new tab but keeps publish navigation in place", () => {
    const html = render("[a](2026-01-02-shared) and [b](2026-01-04-other-pub)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    // only the share link carries the new-tab attributes
    expect(html).toContain('<a href="/share/2026-01-02-shared" target="_blank" rel="noopener noreferrer">a</a>');
    expect(html).toContain('<a href="/posts/2026-01-04-other-pub">b</a>');
  });

  it("rewrites file links to post-dir and root share URLs", () => {
    const html = render("[code](impl.py) and [f](common.txt)");
    expect(html).toContain('href="/2026-01-01-pub/share/impl.py"');
    expect(html).toContain('href="/share/common.txt"');
    // attachments open in a new tab as well
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("rewrites reference-style links without definitions", () => {
    const html = render("见 [定理引用][2026-01-02-shared] 完毕");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("见 ");
    expect(html).toContain(" 完毕");
  });

  it("leaves links to drafts untouched", () => {
    const html = render("[d](2026-01-03-draft)");
    expect(html).toContain('href="2026-01-03-draft"');
    expect(html).not.toContain("/share/2026-01-03-draft");
  });

  it("leaves unknown slugs, external URLs and anchors untouched", () => {
    const html = render("[x](no-such) [y](https://example.com) [z](#sec)");
    expect(html).toContain('href="no-such"');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('href="#sec"');
  });

  it("leaves unresolvable ref-style links as literal text", () => {
    const html = render("a [x][unknown-label] b");
    expect(html).toContain("[x][unknown-label]");
  });

  it("does nothing for files outside the blog collection", () => {
    const html = render("[a](2026-01-02-shared)", "not-a-post");
    expect(html).toContain('href="2026-01-02-shared"');
  });

  it("keeps share and file links relative even with a share origin configured", () => {
    const html = render("[a](2026-01-02-shared) [f](common.txt)");
    expect(html).toContain('href="/share/2026-01-02-shared"');
    expect(html).toContain('href="/share/common.txt"');
    expect(html).not.toContain("share.example.com");
    expect(html).not.toContain("share.wuyaxu.com");
  });

  it("warns with both search paths when a file is missing", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render("[test](fgsm_inpl.py)");
    const messages = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(messages).toContain('file "fgsm_inpl.py" not found');
    expect(messages).toContain(join(root, "2026-01-01-pub", "fgsm_inpl.py"));
    expect(messages).toContain(join(root, "fgsm_inpl.py"));
    spy.mockRestore();
  });

  it("warns when the current post is not in the collection", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render("[a](2026-01-02-shared)", "not-a-post");
    const messages = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(messages).toContain("not found in the blog collection");
    spy.mockRestore();
  });
});
