import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { fromMarkdown } from "mdast-util-from-markdown";

const SAMPLE_BIB = `@article{lamport1978time,
  title     = {Time, Clocks, and the Ordering of Events in a Distributed System},
  author    = {Lamport, Leslie},
  journal   = {Communications of the ACM},
  volume    = {21},
  number    = {7},
  pages     = {558--565},
  year      = {1978},
  publisher = {ACM},
  url       = {https://dl.acm.org/doi/10.1145/359545.359563}
}

@book{tanenbaum2007distributed,
  title     = {Distributed Systems},
  author    = {Tanenbaum, Andrew S. and Van Steen, Maarten},
  year      = {2007},
  publisher = {Pearson Prentice Hall},
  edition   = {2nd}
}

@article{vaswani2017attention,
  title     = {Attention Is All You Need},
  author    = {Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},
  journal   = {NeurIPS},
  volume    = {30},
  year      = {2017}
}`;

vi.mock("node:fs", () => ({
  readFileSync: vi.fn(() => SAMPLE_BIB),
}));

import { parseBibtex, processCitations, resolveBibPath, loadBibFile, loadCascadedEntries, generateBibliography, rehypeCitationPlugin, remarkEscapedAtPlugin } from "./citation";

describe("parseBibtex", () => {
  it("parses article entries", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    expect(entries.size).toBe(3);
    expect(entries.has("lamport1978time")).toBe(true);
  });

  it("extracts author and year", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    const e = entries.get("lamport1978time")!;
    expect(e.author).toBe("Lamport, Leslie");
    expect(e.year).toBe("1978");
    expect(e.title).toBe(
      "Time, Clocks, and the Ordering of Events in a Distributed System",
    );
  });

  it("extracts journal and publisher info", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    const e = entries.get("lamport1978time")!;
    expect(e.journal).toBe("Communications of the ACM");
    expect(e.volume).toBe("21");
    expect(e.number).toBe("7");
    expect(e.pages).toBe("558--565");
  });

  it("extracts optional url field", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    const e = entries.get("lamport1978time")!;
    expect(e.url).toBe("https://dl.acm.org/doi/10.1145/359545.359563");
  });

  it("parses book entries with edition", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    const e = entries.get("tanenbaum2007distributed")!;
    expect(e.type).toBe("book");
    expect(e.publisher).toBe("Pearson Prentice Hall");
    expect(e.edition).toBe("2nd");
  });

  it("ignores comment lines (%)", () => {
    const bib = `% A comment\n@article{test2020, author={A}, title={T}, year={2020}}`;
    const entries = parseBibtex(bib);
    expect(entries.size).toBe(1);
    expect(entries.has("test2020")).toBe(true);
  });

  it("lowercases cite keys", () => {
    const entries = parseBibtex(SAMPLE_BIB);
    expect(entries.has("lamport1978time")).toBe(true);
  });
});

describe("processCitations", () => {
  it("replaces [@key] with author-year link", () => {
    const result = processCitations("See [@lamport1978time].");
    expect(result).toContain("(Lamport, 1978)");
    expect(result).toContain('href="#ref-lamport1978time"');
    expect(result).toContain("citation-link");
  });

  it("replaces @key with author (year)", () => {
    const result = processCitations("@lamport1978time proposed.");
    expect(result).toContain("Lamport (1978)");
    expect(result).toContain('href="#ref-lamport1978time"');
  });

  it("replaces [-@key] with year only", () => {
    const result = processCitations("See [-@lamport1978time].");
    expect(result).toContain("(1978)");
    expect(result).toContain('href="#ref-lamport1978time"');
  });

  it("handles multi-citation with semicolons", () => {
    const result = processCitations(
      "See [@lamport1978time; @tanenbaum2007distributed].",
    );
    expect(result).toContain("Lamport, 1978");
    expect(result).toContain("Tanenbaum & Van Steen, 2007");
    expect(result).toMatch(/\(.*;.*\)/);
  });

  it("generates numbered bibliography [1], [2]", () => {
    const result = processCitations(
      "[@lamport1978time] then [@tanenbaum2007distributed].",
    );
    expect(result).toContain("[1] Lamport, Leslie");
    expect(result).toContain("[2] Tanenbaum, Andrew S.");
    expect(result).toContain('id="refs"');
  });

  it("uses et al. for 3+ authors", () => {
    const result = processCitations("See [@vaswani2017attention].");
    expect(result).toContain("(Vaswani et al., 2017)");
  });

  it("keeps unknown cite keys unchanged", () => {
    const result = processCitations("See [@nonexistent].");
    expect(result).toContain("[@nonexistent]");
  });

  it("does not treat backslash-escaped \\@key as a citation", () => {
    const result = processCitations("mail \\@lamport1978time now");
    expect(result).toContain("\\@lamport1978time");
    expect(result).not.toContain("citation-link");
    expect(result).not.toContain('id="refs"');
  });

  it("renders url as bib-url link in bibliography", () => {
    const result = processCitations("[@lamport1978time].");
    expect(result).toContain(
      'href="https://dl.acm.org/doi/10.1145/359545.359563"',
    );
    expect(result).toContain("bib-url");
  });
});

describe("processCitations (cascaded)", () => {
  const perPostContent = `@article{key1, author={Post, Author}, title={Per-Post Title}, year={2024}}
@article{unique2024, author={Unique, Key}, title={Per-Post Only Entry}, year={2024}}`;

  const blogContent = `@article{key1, author={Blog, Author}, title={Blog Title}, year={2024}}
@article{key2, author={Only, Blog}, title={Blog Only}, year={2024}}`;

  const globalContent = `@article{key1, author={Global, Author}, title={Global Title}, year={2024}}
@article{lamport1978time, author={Lamport, Leslie}, title={Time, Clocks}, year={1978}}`;

  it("1: with postSlug — cascaded lookup", () => {
    vi.mocked(readFileSync)
      .mockImplementationOnce(() => globalContent) // Level 3 (called 1st)
      .mockImplementationOnce(() => blogContent)   // Level 2 (called 2nd)
      .mockImplementationOnce(() => perPostContent); // Level 1 (called 3rd)

    const result = processCitations("[@key1]", { postSlug: "test-post" });
    expect(result).toContain("(Post, 2024)");
    expect(result).toContain("Per-Post Title");
    expect(result).toContain('id="refs"');
  });

  it("2: no options — backward compat", () => {
    const result = processCitations("[@lamport1978time]");
    expect(result).toContain("Lamport, Leslie");
    expect(result).toContain('id="refs"');
  });

  it("3: key override with postSlug — per-post title wins", () => {
    vi.mocked(readFileSync)
      .mockImplementationOnce(() => globalContent) // key1: "Global Title"
      .mockImplementationOnce(() => blogContent)   // key1: "Blog Title"
      .mockImplementationOnce(() => perPostContent); // key1: "Per-Post Title"

    const result = processCitations("[@key1]", { postSlug: "override-post" });
    expect(result).toContain("(Post, 2024)");
    expect(result).toContain("Per-Post Title");
    expect(result).not.toContain("Global Title");
    expect(result).not.toContain("Blog Title");
  });

  it("4: postSlug with different cascade data — entries from all levels", () => {
    vi.mocked(readFileSync)
      .mockImplementationOnce(() => globalContent) // lamport1978time + key1
      .mockImplementationOnce(() => blogContent)   // key2
      .mockImplementationOnce(() => perPostContent); // key1 + unique2024

    const result = processCitations(
      "[@key1; @key2; @lamport1978time; @unique2024]",
      { postSlug: "multi-level-post" },
    );
    expect(result).toContain("Post, Author");
    expect(result).toContain("Per-Post Title");
    expect(result).toContain("Only, Blog");
    expect(result).toContain("Lamport, Leslie");
    expect(result).toContain("Unique, Key");
    expect(result).toContain("Per-Post Only Entry");
    expect(result).toContain('id="refs"');
  });
});

describe("resolveBibPath", () => {
  it("resolves valid slug to per-post references.bib path", () => {
    const result = resolveBibPath("2026-05-31-inference-openvla-on-macos-en");
    expect(result).toBeTruthy();
    expect(result).toContain("src/content/blog");
    expect(result).toContain("2026-05-31-inference-openvla-on-macos-en");
    expect(result).toContain("references.bib");
    expect(result!.endsWith(
      "src/content/blog/2026-05-31-inference-openvla-on-macos-en/references.bib",
    )).toBe(true);
  });

  it("rejects path traversal (../) and returns null", () => {
    const result = resolveBibPath("../../../etc/passwd");
    expect(result).toBeNull();
  });

  it("allows .. as substring (not path component)", () => {
    const result = resolveBibPath("hello..world");
    expect(result).toBeTruthy();
    expect(result).toContain("src/content/blog/hello..world/references.bib");
  });

  it("rejects slash in slug and returns null", () => {
    const result = resolveBibPath("a/b");
    expect(result).toBeNull();
  });

  it("returns null for empty slug", () => {
    const result = resolveBibPath("");
    expect(result).toBeNull();
  });

  it("returns blog-level path for null slug", () => {
    const result = resolveBibPath(null);
    expect(result).toBeTruthy();
    expect(result).toContain("src/content/blog/references.bib");
    expect(result).not.toContain("//");
  });

  it("returns null for undefined slug (type boundary)", () => {
    const result = resolveBibPath(undefined as unknown as string | null);
    expect(result).toBeNull();
  });
});

describe("loadBibFile", () => {
  it("loads a valid bib file and returns parsed entries", () => {
    const bibContent = `@article{test2024,
      author={Test, Author},
      title={Test Title},
      year={2024}
    }`;
    vi.mocked(readFileSync).mockImplementationOnce(() => bibContent);
    const result = loadBibFile("/fake/valid.bib");
    expect(result).not.toBeNull();
    expect(result!.has("test2024")).toBe(true);
    expect(result!.get("test2024")!.author).toBe("Test, Author");
  });

  it("returns null for non-existent file (silent, no throw)", () => {
    const enoent = new Error("ENOENT: no such file or directory");
    (enoent as any).code = "ENOENT";
    vi.mocked(readFileSync).mockImplementationOnce(() => {
      throw enoent;
    });
    const result = loadBibFile("/nonexistent.bib");
    expect(result).toBeNull();
  });

  it("returns empty map for comments-only file", () => {
    vi.mocked(readFileSync).mockImplementationOnce(
      () => "% comment\n% another comment",
    );
    const result = loadBibFile("/fake/comments.bib");
    expect(result).not.toBeNull();
    expect(result!.size).toBe(0);
  });

  it("returns null for malformed BibTeX (silent, no throw)", () => {
    vi.mocked(readFileSync).mockImplementationOnce(() => "@article{broken");
    const result = loadBibFile("/fake/malformed.bib");
    expect(result).toBeNull();
  });

  it("returns empty map for empty file", () => {
    vi.mocked(readFileSync).mockImplementationOnce(() => "");
    const result = loadBibFile("/fake/empty.bib");
    expect(result).not.toBeNull();
    expect(result!.size).toBe(0);
  });
});

describe("loadCascadedEntries", () => {
  const perPostContent = `@article{key1, author={Post, Author}, title={Per-Post Title}, year={2024}}`;

  const blogContent = `@article{key1, author={Blog, Author}, title={Blog Title}, year={2024}}
@article{key2, author={Only, Blog}, title={Blog Only}, year={2024}}`;

  const globalContent = `@article{key1, author={Global, Author}, title={Global Title}, year={2024}}
@article{lamport1978time, author={Lamport, Leslie}, title={Time, Clocks}, year={1978}}`;

  const enoent = (() => {
    const e = new Error("ENOENT: no such file or directory");
    (e as any).code = "ENOENT";
    return e;
  })();

  // mockImplementationOnce chain order: 1st defined → Level 3 global, 2nd → Level 2 blog, 3rd → Level 1 per-post
  function mockLayers(layer3: () => string, layer2: () => string, layer1: () => string) {
    vi.mocked(readFileSync)
      .mockImplementationOnce(layer3)
      .mockImplementationOnce(layer2)
      .mockImplementationOnce(layer1);
  }

  function mockLayers2(layer3: () => string, layer2: () => string) {
    vi.mocked(readFileSync)
      .mockImplementationOnce(layer3)
      .mockImplementationOnce(layer2);
  }

  it("1: cascaded merge with per-post key overriding blog and global", () => {
    mockLayers(
      () => globalContent,
      () => blogContent,
      () => perPostContent,
    );

    const result = loadCascadedEntries("test-post");
    expect(result).toBeInstanceOf(Map);
    expect(result.size).toBeGreaterThan(0);
    expect(result.get("key1")!.title).toBe("Per-Post Title");
    expect(result.get("key2")!.title).toBe("Blog Only");
    expect(result.get("key2")!.author).toBe("Only, Blog");
    expect(result.get("lamport1978time")!.title).toBe("Time, Clocks");
  });

  it("2: per-post bib missing (ENOENT) → falls through to blog + global", () => {
    mockLayers(
      () => SAMPLE_BIB,
      () => blogContent,
      () => { throw enoent; },
    );

    const result = loadCascadedEntries("missing-post");
    expect(result).not.toBeNull();
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("key2")).toBe(true);
    expect(result.get("key1")!.title).toBe("Blog Title");
  });

  it("3: per-post dir exists but no references.bib → falls through", () => {
    mockLayers(
      () => SAMPLE_BIB,
      () => blogContent,
      () => { throw enoent; },
    );

    const result = loadCascadedEntries("dir-exists-no-bib");
    expect(result).not.toBeNull();
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("key2")).toBe(true);
    expect(result.get("key1")!.title).toBe("Blog Title");
  });

  it("4: per-post bib malformed → falls through to blog + global", () => {
    mockLayers(
      () => SAMPLE_BIB,
      () => blogContent,
      () => "@article{broken",
    );

    const result = loadCascadedEntries("malformed-post");
    expect(result).not.toBeNull();
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("key1")).toBe(true);
    expect(result.has("key2")).toBe(true);
  });

  it("5: blog-level bib missing → falls through to global only", () => {
    mockLayers2(
      () => SAMPLE_BIB,
      () => { throw enoent; },
    );

    const result = loadCascadedEntries(null);
    expect(result).not.toBeNull();
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("tanenbaum2007distributed")).toBe(true);
    expect(result.has("key2")).toBe(false);
  });

  it("6: key in all three levels → per-post value wins", () => {
    mockLayers(
      () => globalContent,
      () => blogContent,
      () => perPostContent,
    );

    const result = loadCascadedEntries("override-post");
    expect(result.get("key1")!.title).toBe("Per-Post Title");
    expect(result.get("key1")!.author).toBe("Post, Author");
  });

  it("7: key exists only in blog → resolved from blog", () => {
    const blogOnlyContent = `@article{blogonly2024, author={Blog, Only}, title={Blog Only Entry}, year={2024}}`;
    const otherContent = `@article{diffkey, author={Other, Author}, title={Other Title}, year={2023}}`;

    mockLayers(
      () => SAMPLE_BIB,
      () => blogOnlyContent,
      () => otherContent,
    );

    const result = loadCascadedEntries("blog-only-key");
    expect(result.has("blogonly2024")).toBe(true);
    expect(result.get("blogonly2024")!.author).toBe("Blog, Only");
    expect(result.has("lamport1978time")).toBe(true);
  });

  it("8: key exists only in global → resolved from global", () => {
    mockLayers(
      () => SAMPLE_BIB,
      () => "",
      () => "",
    );

    const result = loadCascadedEntries("global-only-post");
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.get("lamport1978time")!.author).toBe("Lamport, Leslie");
    expect(result.has("key1")).toBe(false);
    expect(result.has("key2")).toBe(false);
  });

  it("9: unknown key not in any level → absent from result", () => {
    mockLayers(
      () => SAMPLE_BIB,
      () => blogContent,
      () => "",
    );

    const result = loadCascadedEntries("unknown-key-test");
    expect(result).not.toBeNull();
    expect(result.has("nonexistentkey")).toBe(false);
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("key1")).toBe(true);
  });

  it("10: null slug → blog + global only, no per-post read", () => {
    mockLayers2(
      () => SAMPLE_BIB,
      () => blogContent,
    );

    const result = loadCascadedEntries(null);
    expect(result).not.toBeNull();
    expect(result.has("lamport1978time")).toBe(true);
    expect(result.has("tanenbaum2007distributed")).toBe(true);
    expect(result.has("key1")).toBe(true);
    expect(result.has("key2")).toBe(true);
  });

  it("11: global bib missing → returns blog + per-post entries without crashing", () => {
    mockLayers(
      () => { throw enoent; },
      () => blogContent,
      () => perPostContent,
    );

    const result = loadCascadedEntries("no-global-post");
    expect(result).not.toBeNull();
    expect(result.has("key1")).toBe(true);
    expect(result.get("key1")!.title).toBe("Per-Post Title");
    expect(result.has("key2")).toBe(true);
    expect(result.get("key2")!.author).toBe("Only, Blog");
    expect(result.has("lamport1978time")).toBe(false);
  });
});

describe("generateBibliography", () => {
  it("renders bibliography from explicit entries Map", () => {
    const entries = new Map();
    entries.set("testkey", {
      type: "article",
      author: "Test, Author",
      title: "Test Title",
      year: "2024",
      journal: "Test Journal",
    });
    const cited = new Map<string, number>();
    cited.set("testkey", 1);

    const result = generateBibliography(cited, entries);
    expect(result).toContain("[1] Test, Author");
    expect(result).toContain("Test Title");
    expect(result).toContain('id="refs"');
    expect(result).toContain('class="references csl-bib-body"');
  });

  it("returns empty string for empty cited Map", () => {
    const entries = new Map();
    entries.set("testkey", {
      type: "article",
      author: "Test, Author",
      title: "Test Title",
      year: "2024",
    });
    const cited = new Map<string, number>();

    const result = generateBibliography(cited, entries);
    expect(result).toBe("");
  });

  it("silently skips cited keys not found in entries", () => {
    const entries = new Map();
    entries.set("key1", {
      type: "article",
      author: "Author, One",
      title: "Title One",
      year: "2023",
    });
    const cited = new Map<string, number>();
    cited.set("key1", 1);
    cited.set("nonexistent", 2);

    const result = generateBibliography(cited, entries);
    // key1 should be present
    expect(result).toContain("[1] Author, One");
    // nonexistent should be silently skipped
    expect(result).not.toContain("[2]");
    expect(result).not.toContain("nonexistent");
  });
});

describe("rehypeCitationPlugin", () => {
  // ── HAST tree builders ────────────────────────────────────────────────────
  function createTextNode(value: string) {
    return { type: "text", value };
  }

  function createParagraph(children: any[]) {
    return { type: "element", tagName: "p", children };
  }

  function createRoot(children: any[]) {
    return { type: "root", children };
  }

  const perPostOverride = `@article{lamport1978time, author={Override, Author}, title={Per-Post Override}, year={2024}}`;

  it("blog vfile.path triggers cascaded loading with per-post entries", () => {
    vi.mocked(readFileSync)
      .mockImplementationOnce(() => SAMPLE_BIB)      // global layer
      .mockImplementationOnce(() => SAMPLE_BIB)      // blog layer
      .mockImplementationOnce(() => perPostOverride); // per-post layer

    const plugin = rehypeCitationPlugin();
    const tree = createRoot([
      createParagraph([createTextNode("[@lamport1978time].")]),
    ]);
    const vfile = {
      path: "/Users/wuyaxu/WorkSpace/site/src/content/blog/test-post.md",
    };

    plugin(tree, vfile);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("Override, Author");
    expect(serialized).toContain("Per-Post Override");
    expect(serialized).toContain("csl-bib-body");
  });

  it("non-blog vfile.path uses global entries only", () => {
    const plugin = rehypeCitationPlugin();
    const tree = createRoot([
      createParagraph([createTextNode("[@lamport1978time].")]),
    ]);
    const vfile = {
      path: "/Users/wuyaxu/WorkSpace/site/src/pages/about.mdx",
    };

    plugin(tree, vfile);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("(Lamport, 1978)");
    expect(serialized).toContain("csl-bib-body");
  });

  it("non-blog path falls back to global bib", () => {
    const plugin = rehypeCitationPlugin();
    const tree = createRoot([
      createParagraph([createTextNode("[@tanenbaum2007distributed].")]),
    ]);
    const vfile = {
      path: "/Users/wuyaxu/WorkSpace/site/src/pages/about.mdx",
    };

    plugin(tree, vfile);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("(Tanenbaum & Van Steen, 2007)");
  });

  it("preserves unknown cite keys unchanged", () => {
    const plugin = rehypeCitationPlugin();
    const tree = createRoot([
      createParagraph([createTextNode("[@nonexistent].")]),
    ]);
    const vfile = {
      path: "/Users/wuyaxu/WorkSpace/site/src/content/blog/normal-post.md",
    };

    plugin(tree, vfile);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("[@nonexistent]");
  });
});

describe("remarkEscapedAtPlugin", () => {
  const SENTINEL = "\uE000";

  function firstTextValue(md: string): string {
    const tree = fromMarkdown(md);
    remarkEscapedAtPlugin()(tree, { value: md });
    return (tree.children[0] as any).children[0].value;
  }

  it("masks backslash-escaped @ with the sentinel", () => {
    expect(firstTextValue("hello \\@world foo")).toBe(
      `hello ${SENTINEL}world foo`,
    );
  });

  it("leaves plain @ untouched", () => {
    expect(firstTextValue("hello @world foo")).toBe("hello @world foo");
  });

  it("does not mask @ following an escaped backslash", () => {
    expect(firstTextValue("mail me \\\\@world")).toBe("mail me \\@world");
  });

  it("masks only the escaped @ in mixed text", () => {
    expect(firstTextValue("a \\@b and @c mix")).toBe(
      `a ${SENTINEL}b and @c mix`,
    );
  });

  it("does not mask @ decoded from a character reference", () => {
    expect(firstTextValue("entity &#64;home done")).toBe(
      "entity @home done",
    );
  });

  it("ignores text nodes without position info", () => {
    const tree = {
      type: "root",
      children: [{ type: "text", value: "a @b" }],
    };
    expect(() =>
      remarkEscapedAtPlugin()(tree, { value: "a @b" }),
    ).not.toThrow();
    expect((tree.children[0] as any).value).toBe("a @b");
  });

  it("no-ops when vfile value is not a string", () => {
    const tree = fromMarkdown("hi \\@x");
    expect(() => remarkEscapedAtPlugin()(tree, {})).not.toThrow();
    expect((tree.children[0] as any).children[0].value).toBe("hi @x");
  });
});

describe("rehypeCitationPlugin sentinel restore", () => {
  const SENTINEL = "\uE000";

  function createRootWithText(value: string) {
    return {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          children: [{ type: "text", value }],
        },
      ],
    };
  }

  it("restores sentinels even when the post has no citations", () => {
    const plugin = rehypeCitationPlugin();
    const tree = createRootWithText(`mail ${SENTINEL}someone today`);
    plugin(tree as any, { path: "/site/src/pages/x.mdx" });
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("@someone");
    expect(serialized).not.toContain(SENTINEL);
  });

  it("restores sentinels in nodes rewritten to raw by citation replacement", () => {
    const plugin = rehypeCitationPlugin();
    const tree = createRootWithText(
      `see ${SENTINEL}nobody and @lamport1978time ok`,
    );
    plugin(tree as any, { path: "/site/src/pages/x.mdx" });
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("@nobody");
    expect(serialized).toContain("Lamport (1978)");
    expect(serialized).not.toContain(SENTINEL);
  });
});

describe("escaped @ end-to-end (remark + rehype pipeline)", () => {
  const SENTINEL = "\uE000";

  async function render(md: string): Promise<string> {
    const processor = unified()
      .use(remarkParse)
      .use(remarkEscapedAtPlugin)
      .use(remarkRehype)
      .use(rehypeCitationPlugin)
      .use(rehypeStringify, { allowDangerousHtml: true });
    const file = await processor.process({
      value: md,
      path: "/site/src/pages/test.mdx",
    });
    return String(file);
  }

  it("renders \\@citekey as literal text, not a citation", async () => {
    const html = await render("contact \\@lamport1978time for details");
    expect(html).toContain("@lamport1978time");
    expect(html).not.toContain("citation-link");
    expect(html).not.toContain('id="refs"');
    expect(html).not.toContain(SENTINEL);
  });

  it("still renders unescaped @citekey as a citation", async () => {
    const html = await render("@lamport1978time proposed it");
    expect(html).toContain("citation-link");
    expect(html).toContain("Lamport (1978)");
  });

  it("escaped backslash before @ does not cite", async () => {
    const html = await render("path \\\\@lamport1978time end");
    expect(html).not.toContain("citation-link");
    expect(html).toContain("\\@lamport1978time");
  });

  it("handles mixed escaped and real citations in one post", async () => {
    const html = await render(
      "see \\@lamport1978time but also @tanenbaum2007distributed here",
    );
    expect(html).toContain("Tanenbaum & Van Steen (2007)");
    expect(html).toContain("@lamport1978time");
    expect(html).not.toContain("Lamport (1978)");
    expect(html).not.toContain(SENTINEL);
    expect(html).toContain("Tanenbaum, Andrew S.");
    expect(html).not.toContain("Lamport, Leslie.");
  });
});

describe("rehypeCitationPlugin code/link skipping", () => {
  function root(children: any[]) {
    return { type: "root", children };
  }
  function p(children: any[]) {
    return { type: "element", tagName: "p", properties: {}, children };
  }
  function el(tagName: string, children: any[], properties: any = {}) {
    return { type: "element", tagName, properties, children };
  }
  function text(value: string) {
    return { type: "text", value };
  }
  const vfile = { path: "/site/src/pages/x.mdx" };

  it("leaves code block content untouched when citations exist elsewhere", () => {
    const plugin = rehypeCitationPlugin();
    const codeText = text("@dataclass\nclass Point:\n    x: int\n");
    const tree = root([
      p([text("See [@lamport1978time].")]),
      el("pre", [el("code", [codeText])]),
    ]);
    plugin(tree as any, vfile);
    expect(codeText.type).toBe("text");
    expect(codeText.value).toBe("@dataclass\nclass Point:\n    x: int\n");
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("citation-link");
    expect(serialized).toContain("csl-bib-body");
  });

  it("does not collect keys appearing only inside code", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([
      p([text("[@lamport1978time]")]),
      el("pre", [el("code", [text("[@vaswani2017attention]")])]),
    ]);
    plugin(tree as any, vfile);
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("Lamport");
    expect(serialized).not.toContain("Vaswani");
    expect(serialized).toContain("[@vaswani2017attention]");
  });

  it("produces no bibliography when citation-like text is only inside code", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([
      el("pre", [el("code", [text("[@lamport1978time]")])]),
    ]);
    plugin(tree as any, vfile);
    expect(JSON.stringify(tree)).not.toContain("csl-bib-body");
  });

  it("skips inline code", () => {
    const plugin = rehypeCitationPlugin();
    const inlineText = text("[@lamport1978time]");
    const tree = root([
      p([text("Use "), el("code", [inlineText]), text(" freely")]),
    ]);
    plugin(tree as any, vfile);
    expect(inlineText.type).toBe("text");
    const serialized = JSON.stringify(tree);
    expect(serialized).not.toContain("citation-link");
    expect(serialized).not.toContain("csl-bib-body");
  });

  it("skips link text to avoid nested anchors", () => {
    const plugin = rehypeCitationPlugin();
    const linkText = text("@lamport1978time");
    const tree = root([
      p([el("a", [linkText], { href: "https://example.com" })]),
    ]);
    plugin(tree as any, vfile);
    expect(linkText.type).toBe("text");
    expect(JSON.stringify(tree)).not.toContain("citation-link");
  });

  it("keeps non-key @word matches as plain text nodes", () => {
    const plugin = rehypeCitationPlugin();
    const mentionText = text("mail @someone today");
    const tree = root([p([mentionText]), p([text("[@lamport1978time]")])]);
    plugin(tree as any, vfile);
    expect(mentionText.type).toBe("text");
    expect(mentionText.value).toBe("mail @someone today");
  });

  it("preserves multi-key brackets when no key is known", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([
      p([text("see [@foo; @bar] here")]),
      p([text("[@lamport1978time]")]),
    ]);
    plugin(tree as any, vfile);
    expect(JSON.stringify(tree)).toContain("see [@foo; @bar] here");
  });
});
