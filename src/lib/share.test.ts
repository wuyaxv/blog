import { describe, it, expect, beforeAll, vi } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

let root: string; // blog/ root, kept short for the existing fixture paths
let contentRoot: string;
let shareRoot: string;

beforeAll(() => {
  root = join(mkdtempSync(join(tmpdir(), "share-test-")), "blog");
  contentRoot = dirname(root);
  shareRoot = join(contentRoot, "share");
  mkdirSync(root, { recursive: true });
  mkdirSync(shareRoot);
  const post = (name: string, fm: string, body: string, dir = root) =>
    writeFileSync(join(dir, `${name}.md`), `---\n${fm}\n---\n\n${body}\n`);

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
  post(
    "2026-01-02-shared",
    'title: Shared\ndate: 2026-01-02\ntag: tech\nexcerpt: x\nstatus: publish',
    "Shared body with [code](shared.py), [common](shared-common.txt), and [legacy common](common.txt).",
    join(shareRoot),
  );
  post("2026-01-03-draft", 'title: Draft\ndate: 2026-01-03\ntag: tech\nexcerpt: x\nstatus: draft', "Draft links [s](secret.py).");
  post("2026-01-04-other-pub", 'title: Other\ndate: 2026-01-04\ntag: tech\nexcerpt: x', "No status → publish default.");
  post(
    "2026-01-05-legacy-share",
    'title: Legacy\ntag: tech\nexcerpt: x\nstatus: share',
    "The old frontmatter share value no longer controls visibility.",
  );
  post(
    "2026-01-06-shared-draft",
    'title: Shared draft\ntag: tech\nexcerpt: x\nstatus: draft',
    "Draft links [s](shared-secret.py).",
    join(shareRoot),
  );

  mkdirSync(join(root, "2026-01-01-pub"));
  writeFileSync(join(root, "2026-01-01-pub", "impl.py"), "print('hi')\n");
  writeFileSync(join(root, "2026-01-01-pub", "analysis.ipynb"), "{}\n");
  mkdirSync(join(root, "2026-01-03-draft"));
  writeFileSync(join(root, "2026-01-03-draft", "secret.py"), "secret\n");
  mkdirSync(join(shareRoot, "2026-01-02-shared"));
  writeFileSync(join(shareRoot, "2026-01-02-shared", "shared.py"), "print('shared')\n");
  mkdirSync(join(shareRoot, "2026-01-06-shared-draft"));
  writeFileSync(join(shareRoot, "2026-01-06-shared-draft", "shared-secret.py"), "secret\n");
  writeFileSync(join(root, "common.txt"), "shared file\n");
  writeFileSync(join(root, "orphan.py"), "never referenced\n");
  writeFileSync(join(root, "bundle.zip"), "PK\x03\x04 fake\n");
  writeFileSync(join(shareRoot, "shared-common.txt"), "share root file\n");
  writeFileSync(join(shareRoot, "orphan.py"), "never referenced\n");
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
  it("derives share from the directory and publish/draft from frontmatter", () => {
    const s = buildPostStatuses(contentRoot);
    expect(s.get("2026-01-01-pub")).toBe("publish");
    expect(s.get("share/2026-01-02-shared")).toBe("share");
    expect(s.get("2026-01-03-draft")).toBe("draft");
    expect(s.get("share/2026-01-06-shared-draft")).toBe("draft");
    expect(s.get("2026-01-04-other-pub")).toBe("publish");
  });

  it("does not enable sharing through legacy frontmatter", () => {
    expect(buildPostStatuses(contentRoot).get("2026-01-05-legacy-share")).toBe("publish");
  });
});

describe("resolvePostRef", () => {
  it("maps publish → /posts and share-directory posts → /share", () => {
    const s = buildPostStatuses(contentRoot);
    expect(resolvePostRef("2026-01-01-pub", s)?.url).toBe("/posts/2026-01-01-pub");
    expect(resolvePostRef("2026-01-02-shared", s)?.url).toBe("/share/2026-01-02-shared");
    expect(resolvePostRef("2026-01-05-legacy-share", s)?.url).toBe("/posts/2026-01-05-legacy-share");
  });

  it("rejects public drafts, share-directory drafts and unknown slugs", () => {
    const s = buildPostStatuses(contentRoot);
    expect(resolvePostRef("2026-01-03-draft", s)).toBeNull();
    expect(resolvePostRef("2026-01-06-shared-draft", s)).toBeNull();
    expect(resolvePostRef("no-such-post", s)).toBeNull();
  });
});

describe("resolveFileRef", () => {
  it("prefers a public post's asset dir over the blog root", () => {
    expect(resolveFileRef("2026-01-01-pub", "impl.py", contentRoot)?.route).toBe("2026-01-01-pub/share/impl.py");
    expect(resolveFileRef("2026-01-01-pub", "common.txt", contentRoot)?.route).toBe("share/common.txt");
    expect(resolveFileRef("2026-01-01-pub", "nope.py", contentRoot)).toBeNull();
  });

  it("resolves share-post assets and share-root files without exposing the source prefix in URLs", () => {
    const own = resolveFileRef("share/2026-01-02-shared", "shared.py", contentRoot);
    expect(own?.route).toBe("2026-01-02-shared/share/shared.py");
    expect(own?.absPath).toBe(join(shareRoot, "2026-01-02-shared", "shared.py"));

    const common = resolveFileRef("share/2026-01-02-shared", "shared-common.txt", contentRoot);
    expect(common?.route).toBe("share/shared-common.txt");
    expect(common?.absPath).toBe(join(shareRoot, "shared-common.txt"));
  });

  it("keeps blog-root common files available to migrated share posts", () => {
    expect(resolveFileRef("share/2026-01-02-shared", "common.txt", contentRoot)?.route).toBe("share/common.txt");
  });
});

// ── manifest (allowlist) ───────────────────────────────────────────────────

describe("buildShareManifest", () => {
  function collisionPost(dir: string, slug: string) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, `${slug}.md`),
      "---\nstatus: publish\n---\n\n[data](data.txt)\n",
    );
  }

  it("allowlists referenced files from both public and share-directory posts", () => {
    const manifest = buildShareManifest(contentRoot);
    expect(manifest.rootFiles.map((f) => f.name)).toEqual(["common.txt", "shared-common.txt"]);
    expect(manifest.postFiles.map((f) => `${f.postSlug}/${f.name}`)).toEqual([
      "2026-01-01-pub/impl.py",
      "2026-01-02-shared/shared.py",
    ]);
  });

  it("never serves unreferenced files or files owned by either kind of draft", () => {
    const manifest = buildShareManifest(contentRoot);
    const all = [...manifest.rootFiles, ...manifest.postFiles].map((f) => f.name);
    expect(all).not.toContain("orphan.py");
    expect(all).not.toContain("secret.py");
    expect(all).not.toContain("shared-secret.py");
  });

  it("warns about missing files", () => {
    const manifest = buildShareManifest(contentRoot);
    expect(manifest.warnings.some((w) => w.includes("nope.py"))).toBe(true);
  });

  it("rejects different common files that claim the same /share/<name> route", () => {
    const collisionRoot = mkdtempSync(join(tmpdir(), "share-common-collision-"));
    const publicDir = join(collisionRoot, "blog");
    const shareDir = join(collisionRoot, "share");
    collisionPost(publicDir, "public");
    collisionPost(shareDir, "shared");
    writeFileSync(join(publicDir, "data.txt"), "public\n");
    writeFileSync(join(shareDir, "data.txt"), "share\n");

    const build = () => buildShareManifest(collisionRoot);
    expect(build).toThrow("Attachment route collision at /share/data.txt");
    expect(build).toThrow(join(publicDir, "data.txt"));
    expect(build).toThrow(join(shareDir, "data.txt"));
  });

  it("rejects same-slug post assets that claim the same attachment route", () => {
    const collisionRoot = mkdtempSync(join(tmpdir(), "share-post-collision-"));
    for (const dir of [join(collisionRoot, "blog"), join(collisionRoot, "share")]) {
      collisionPost(dir, "same-post");
      mkdirSync(join(dir, "same-post"), { recursive: true });
      writeFileSync(join(dir, "same-post", "data.txt"), `${dir}\n`);
    }

    expect(() => buildShareManifest(collisionRoot)).toThrow(
      "Attachment route collision at /same-post/share/data.txt",
    );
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
    expect(contentHeaders("analysis.ipynb")["Content-Disposition"]).toContain("attachment");
  });
});

// ── remark plugin ──────────────────────────────────────────────────────────

function render(md: string, slug = "2026-01-01-pub"): string {
  const statuses = buildPostStatuses(contentRoot);
  const processor = unified()
    .use(remarkParse)
    .use(remarkPostLinks, { statuses, root: contentRoot })
    .use(remarkRehype);
  const tree = processor.runSync(processor.parse(md), {
    path: slug.startsWith("share/")
      ? join(contentRoot, `${slug}.md`)
      : join(root, `${slug}.md`),
    basename: `${slug.split("/").pop()}.md`,
  } as any);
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
    expect(html).toContain('<a href="/share/2026-01-02-shared" target="_blank" rel="noopener noreferrer">a</a>');
    expect(html).toContain('<a href="/posts/2026-01-04-other-pub">b</a>');
  });

  it("rewrites file links to post-dir and root share URLs", () => {
    const html = render("[code](impl.py) and [f](common.txt)");
    expect(html).toContain('href="/2026-01-01-pub/share/impl.py"');
    expect(html).toContain('href="/share/common.txt"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("opens notebooks in the static reader instead of downloading raw JSON", () => {
    const html = render("[the notebook](analysis.ipynb)");
    expect(html).toContain(
      'href="/share/notebook/2026-01-01-pub/share/analysis.ipynb"',
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("rewrites links inside share posts against the share directory", () => {
    const html = render(
      "[code](shared.py) and [common](shared-common.txt)",
      "share/2026-01-02-shared",
    );
    expect(html).toContain('href="/2026-01-02-shared/share/shared.py"');
    expect(html).toContain('href="/share/shared-common.txt"');
  });

  it("rewrites reference-style links without definitions", () => {
    const html = render("见 [定理引用][2026-01-02-shared] 完毕");
    expect(html).toContain('href="/share/2026-01-02-shared"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("见 ");
    expect(html).toContain(" 完毕");
  });

  it("leaves links to public and share-directory drafts untouched", () => {
    const html = render("[d](2026-01-03-draft) [s](2026-01-06-shared-draft)");
    expect(html).toContain('href="2026-01-03-draft"');
    expect(html).toContain('href="2026-01-06-shared-draft"');
    expect(html).not.toContain("/share/2026-01-06-shared-draft");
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

  it("warns with both search paths when a public-post file is missing", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render("[test](fgsm_inpl.py)");
    const messages = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(messages).toContain('file "fgsm_inpl.py" not found');
    expect(messages).toContain(join(root, "2026-01-01-pub", "fgsm_inpl.py"));
    expect(messages).toContain(join(root, "fgsm_inpl.py"));
    spy.mockRestore();
  });

  it("warns with share-directory search paths when a share-post file is missing", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render("[test](missing.py)", "share/2026-01-02-shared");
    const messages = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(messages).toContain(join(shareRoot, "2026-01-02-shared", "missing.py"));
    expect(messages).toContain(join(shareRoot, "missing.py"));
    spy.mockRestore();
  });

  it("warns when the current post is not in the collection", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    render("[a](2026-01-02-shared)", "not-a-post");
    const messages = spy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(messages).toContain("not found in a content collection");
    spy.mockRestore();
  });
});
