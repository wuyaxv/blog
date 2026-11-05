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
    expect(result).toContain("Tanenbaum &amp; Van Steen, 2007");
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

  it("resolves share-post bibliographies inside the share directory", () => {
    const result = resolveBibPath("share/test-post");
    expect(result!.endsWith(
      "src/content/blog/share/test-post/references.bib",
    )).toBe(true);
  });

  it("rejects arbitrary nested paths in slug and returns null", () => {
    expect(resolveBibPath("a/b")).toBeNull();
    expect(resolveBibPath("share/a/b")).toBeNull();
    expect(resolveBibPath("share/../a")).toBeNull();
    expect(resolveBibPath("share\\a")).toBeNull();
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

  it("share vfile.path loads the bibliography from its share asset directory", () => {
    const read = vi.mocked(readFileSync)
      .mockImplementationOnce(() => SAMPLE_BIB)
      .mockImplementationOnce(() => SAMPLE_BIB)
      .mockImplementationOnce(() => perPostOverride);

    const plugin = rehypeCitationPlugin();
    const tree = createRoot([
      createParagraph([createTextNode("[@lamport1978time].")]),
    ]);
    plugin(tree, {
      path: "/Users/wuyaxu/WorkSpace/site/src/content/blog/share/test-post.md",
    });

    expect(JSON.stringify(tree)).toContain("Per-Post Override");
    expect(read.mock.calls.at(-1)?.[0]).toContain("src/content/blog/share/test-post/references.bib");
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

  it("restores sentinels in nodes rewritten to elements by citation replacement", () => {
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
    expect(html).toContain("Van Steen (2007)");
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

// ── Extended BibTeX parsing ─────────────────────────────────────────────────

describe("parseBibtex extended syntax", () => {
  it("preserves titles with nested protective braces", () => {
    const bib = `@inproceedings{dean2008mapreduce,
      title     = {{MapReduce}: Simplified Data Processing on Large Clusters},
      author    = {Dean, Jeffrey and Ghemawat, Sanjay},
      booktitle = {OSDI},
      year      = {2008}
    }`;
    const entries = parseBibtex(bib);
    expect(entries.get("dean2008mapreduce")!.title).toBe(
      "MapReduce: Simplified Data Processing on Large Clusters",
    );
  });

  it("parses quoted field values", () => {
    const bib = `@article{q2020, author={A, B}, title="Quoted {Title} Here", year={2020}}`;
    const entries = parseBibtex(bib);
    expect(entries.get("q2020")!.title).toBe("Quoted Title Here");
  });

  it("parses bare (unbraced) field values", () => {
    const bib = `@article{bare2021, author={A, B}, title={T}, year=2021, volume=3}`;
    const entries = parseBibtex(bib);
    expect(entries.get("bare2021")!.year).toBe("2021");
    expect(entries.get("bare2021")!.volume).toBe("3");
  });

  it("derives year from BibLaTeX date field", () => {
    const bib = `@online{site, author={A}, title={T}, date={2026-05-01}, url={https://x.com}}`;
    const entries = parseBibtex(bib);
    expect(entries.get("site")!.year).toBe("2026");
  });

  it("year field wins over date when both present", () => {
    const bib = `@misc{yw, author={A}, title={T}, year={1999}, date={2026-01-01}}`;
    expect(parseBibtex(bib).get("yw")!.year).toBe("1999");
  });

  it("parses extended fields (doi, editor, school, institution, organization, howpublished, note, urldate)", () => {
    const bib = `@phdthesis{phd,
      author={Doe, John}, title={Great Thesis}, year={2020},
      school={MIT}, doi={10.1000/xyz123}, note={Note text}
    }
    @incollection{inc,
      author={A}, title={Chapter}, year={2019},
      editor={Ed, One and Ed, Two}, booktitle={Anthology},
      publisher={Pub}, pages={1--20}
    }
    @online{web,
      author={W}, title={Page}, year={2024},
      organization={Site Name}, url={https://example.com}, urldate={2026-10-19}
    }
    @techreport{tr,
      author={R}, title={Report}, year={2018},
      institution={Lab}, number={TR-2018-01}
    }
    @manual{man, author={M}, title={Manual}, year={2017}, organization={Org}}
    @booklet{bkl, author={B}, title={Booklet}, year={2016}, howpublished={Self-published}}`;
    const entries = parseBibtex(bib);
    expect(entries.get("phd")!.school).toBe("MIT");
    expect(entries.get("phd")!.doi).toBe("10.1000/xyz123");
    expect(entries.get("inc")!.editor).toBe("Ed, One and Ed, Two");
    expect(entries.get("web")!.organization).toBe("Site Name");
    expect(entries.get("web")!.urldate).toBe("2026-10-19");
    expect(entries.get("tr")!.institution).toBe("Lab");
    expect(entries.get("man")!.organization).toBe("Org");
    expect(entries.get("bkl")!.howpublished).toBe("Self-published");
  });
});

// ── Bibliography rendering per entry type ───────────────────────────────────

describe("generateBibliography entry types", () => {
  function bibOf(entry: Record<string, string>): string {
    const entries = new Map();
    entries.set("k", entry);
    const cited = new Map<string, number>([["k", 1]]);
    return generateBibliography(cited, entries);
  }

  it("renders @phdthesis with dissertation label and school", () => {
    const html = bibOf({ type: "phdthesis", author: "Doe, John", title: "T", year: "2020", school: "MIT" });
    expect(html).toContain("[Doctoral dissertation]");
    expect(html).toContain("MIT");
  });

  it("renders @mastersthesis with thesis label and school", () => {
    const html = bibOf({ type: "mastersthesis", author: "Doe, John", title: "T", year: "2020", school: "Stanford" });
    expect(html).toContain("[Master's thesis]");
    expect(html).toContain("Stanford");
  });

  it("renders @techreport with report number and institution", () => {
    const html = bibOf({ type: "techreport", author: "R", title: "T", year: "2018", number: "TR-01", institution: "Bell Labs" });
    expect(html).toContain("(Report No. TR-01)");
    expect(html).toContain("Bell Labs");
  });

  it("renders @incollection with editors, booktitle, pages and publisher", () => {
    const html = bibOf({
      type: "incollection", author: "A", title: "Chapter", year: "2019",
      editor: "Ed, One and Ed, Two", booktitle: "Anthology", pages: "1--20", publisher: "OUP",
    });
    expect(html).toContain("In Ed, One, Ed, Two (Eds.),");
    expect(html).toContain("<i>Anthology</i>");
    expect(html).toContain("(pp. 1--20)");
    expect(html).toContain("OUP");
  });

  it("renders @inproceedings with booktitle and pages", () => {
    const html = bibOf({ type: "inproceedings", author: "A", title: "T", year: "2008", booktitle: "OSDI", pages: "1--13" });
    expect(html).toContain("In <i>OSDI</i>");
    expect(html).toContain("(pp. 1--13)");
  });

  it("renders @online with site name and retrieval date", () => {
    const html = bibOf({
      type: "online", author: "Wuyaxu", title: "Great Post", year: "2026",
      organization: "Notes From the Underground", url: "https://blog.wuyaxu.com/x", urldate: "2026-10-19",
    });
    expect(html).toContain("<i>Notes From the Underground</i>");
    expect(html).toContain("Retrieved 2026-10-19");
    expect(html).toContain('href="https://blog.wuyaxu.com/x"');
  });

  it("renders @manual with organization and @booklet with howpublished", () => {
    const man = bibOf({ type: "manual", author: "M", title: "T", year: "2017", organization: "GNU" });
    expect(man).toContain("GNU");
    const bkl = bibOf({ type: "booklet", author: "B", title: "T", year: "2016", howpublished: "Self-published" });
    expect(bkl).toContain("Self-published");
  });

  it("renders @unpublished and falls back for @misc", () => {
    const un = bibOf({ type: "unpublished", author: "U", title: "T", year: "2024", note: "Under review" });
    expect(un).toContain("[Unpublished manuscript]");
    expect(un).toContain("Under review");
    const misc = bibOf({ type: "misc", author: "M", title: "T", year: "2024", note: "Preprint" });
    expect(misc).toContain("Preprint");
  });

  it("renders doi as a doi.org link and strips url prefixes", () => {
    const html = bibOf({ type: "article", author: "A", title: "T", year: "2020", journal: "J", doi: "https://doi.org/10.1000/xyz123" });
    expect(html).toContain('href="https://doi.org/10.1000/xyz123"');
  });

  it("omits author gracefully when missing", () => {
    const html = bibOf({ type: "online", title: "Page", year: "2024", url: "https://x.com" });
    expect(html).toContain("(2024).");
    expect(html).not.toContain("undefined");
  });

  it("escapes HTML in all bib fields (XSS hardening)", () => {
    const html = bibOf({
      type: "article", author: 'A<script>alert(1)</script>', title: '<img src=x onerror=alert(1)>',
      year: "2020", journal: 'J"><b>',
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;img");
  });

  it("sanitizes citekeys used in anchor ids (attribute injection hardening)", () => {
    const entries = new Map();
    entries.set('x"><img', { type: "misc", author: "A", title: "T", year: "2020" });
    const cited = new Map<string, number>([['x"><img', 1]]);
    const html = generateBibliography(cited, entries);
    expect(html).not.toContain('id="ref-x"><img"');
    expect(html).toContain('id="ref-ximg"');
  });
});

// ── \nocite ─────────────────────────────────────────────────────────────────

describe("processCitations \\nocite", () => {
  it("lists nocited entries without an in-text citation", () => {
    const result = processCitations("Some text.\n\n\\nocite{lamport1978time}");
    expect(result).not.toContain("\\nocite");
    expect(result).not.toContain("citation-link");
    expect(result).toContain('id="refs"');
    expect(result).toContain("[1] Lamport, Leslie");
  });

  it("supports comma- and semicolon-separated key lists", () => {
    const result = processCitations(
      "\\nocite{lamport1978time, tanenbaum2007distributed; @vaswani2017attention}",
    );
    expect(result).toContain("[1] Lamport, Leslie");
    expect(result).toContain("[2] Tanenbaum, Andrew S.");
    expect(result).toContain("[3] Vaswani, Ashish");
  });

  it("shares numbering with citations in document order", () => {
    const result = processCitations(
      "Cited [@lamport1978time].\n\n\\nocite{tanenbaum2007distributed}",
    );
    expect(result).toContain("(Lamport, 1978)");
    expect(result).toContain("[1] Lamport, Leslie");
    expect(result).toContain("[2] Tanenbaum, Andrew S.");
  });

  it("removes directives with unknown keys without rendering an entry", () => {
    const result = processCitations("Text. \\nocite{unknownkey}");
    expect(result).not.toContain("\\nocite");
    expect(result).not.toContain('id="refs"');
  });

  it("supports the nocite option (frontmatter-style)", () => {
    const result = processCitations("Cited [@lamport1978time].", {
      nocite: ["tanenbaum2007distributed"],
    });
    expect(result).toContain("[1] Lamport, Leslie");
    expect(result).toContain("[2] Tanenbaum, Andrew S.");
  });
});

describe("rehypeCitationPlugin \\nocite", () => {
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

  it("lists nocited entries in the bibliography and strips the directive", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([
      p([text("Body text.")]),
      p([text("\\nocite{lamport1978time}")]),
    ]);
    plugin(tree as any, vfile);
    const serialized = JSON.stringify(tree);
    expect(serialized).not.toContain("nocite");
    expect(serialized).toContain("csl-bib-body");
    expect(serialized).toContain("ref-lamport1978time");
    expect(serialized).toContain("Lamport, Leslie");
    // No in-text citation anchors (the highlight script merely references
    // the "citation-link" class in its event-delegation selector).
    expect(serialized).not.toContain('class=\\"citation-link\\"');
  });

  it("numbers nocited entries after cited ones", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([
      p([text("See [@lamport1978time].")]),
      p([text("\\nocite{tanenbaum2007distributed}")]),
    ]);
    plugin(tree as any, vfile);
    const serialized = JSON.stringify(tree);
    // Citation [1] precedes the nocited [2] in document order.
    expect(serialized.indexOf("ref-lamport1978time")).toBeLessThan(
      serialized.indexOf("ref-tanenbaum2007distributed"),
    );
    expect(serialized).toContain("Lamport, Leslie");
    expect(serialized).toContain("Tanenbaum, Andrew S.");
  });

  it("ignores directives inside code blocks", () => {
    const plugin = rehypeCitationPlugin();
    const codeText = text("\\nocite{lamport1978time}");
    const tree = root([el("pre", [el("code", [codeText])])]);
    plugin(tree as any, vfile);
    expect(codeText.value).toBe("\\nocite{lamport1978time}");
    expect(JSON.stringify(tree)).not.toContain("csl-bib-body");
  });

  it("reads frontmatter nocite from vfile.data.astro.frontmatter", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([p([text("Body text without citations.")])]);
    const file = {
      path: "/site/src/pages/x.mdx",
      data: { astro: { frontmatter: { nocite: ["lamport1978time", "@Tanenbaum2007Distributed"] } } },
    };
    plugin(tree as any, file);
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("csl-bib-body");
    expect(serialized).toContain("Lamport, Leslie");
    expect(serialized).toContain("Tanenbaum, Andrew S.");
  });

  it("combines frontmatter nocite with in-text citations", () => {
    const plugin = rehypeCitationPlugin();
    const tree = root([p([text("See [@vaswani2017attention].")])]);
    const file = {
      path: "/site/src/pages/x.mdx",
      data: { astro: { frontmatter: { nocite: ["lamport1978time"] } } },
    };
    plugin(tree as any, file);
    const serialized = JSON.stringify(tree);
    expect(serialized).toContain("Vaswani, Ashish");
    expect(serialized).toContain("Lamport, Leslie");
  });

  it("emits only hast element/text nodes, never raw (MDX recma compatibility)", () => {
    // The MDX pipeline compiles hast via recma, which throws
    // "Cannot handle unknown node `raw`" — citation replacements and the
    // bibliography must therefore be real element trees.
    const plugin = rehypeCitationPlugin();
    const tree = root([
      p([text("See [@lamport1978time] and [@vaswani2017attention; @tanenbaum2007distributed].")]),
      p([text("\\nocite{lamport1978time}")]),
    ]);
    plugin(tree as any, vfile);

    const rawNodes: any[] = [];
    (function walk(node: any) {
      if (node.type === "raw") rawNodes.push(node);
      if (node.children) for (const c of node.children) walk(c);
    })(tree);
    expect(rawNodes).toEqual([]);

    const serialized = JSON.stringify(tree);
    expect(serialized).toContain('"tagName":"a"');
    expect(serialized).toContain('"tagName":"div"');
    expect(serialized).toContain('"tagName":"script"');
  });
});
