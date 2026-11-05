import { describe, expect, it } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import { visit } from "unist-util-visit";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { rehypeFootnotes } from "./footnote";
import { rehypeCitationPlugin } from "./citation";
import { rehypeLicense } from "./license";
import { rehypeHeadingLinks } from "./heading";

function parseFootnotes(markdown: string): any {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);
  return processor.runSync(processor.parse(markdown));
}

function render(markdown: string): string {
  const tree = parseFootnotes(markdown);
  rehypeFootnotes()(tree);
  return toHtml(tree);
}

describe("rehypeFootnotes", () => {
  it("renders numbered superscript links and a linked ordered list", () => {
    const html = render("First[^alpha] then second[^beta].\n\n[^alpha]: Alpha note.\n[^beta]: Beta **note**.");

    expect(html).toContain('<sup class="footnote-ref">');
    expect(html).toContain('href="#user-content-fn-alpha"');
    expect(html).toContain('id="user-content-fnref-alpha"');
    expect(html).toContain('class="footnote-link"');
    expect(html).toContain("data-footnote-ref");
    expect(html).toContain('id="footnotes"');
    expect(html).toContain("data-footnotes");
    expect(html).toContain('aria-labelledby="footnote-label"');
    expect(html).toContain("<ol>");
    expect(html).toContain('<li id="user-content-fn-alpha">');
    expect(html).toContain('<li id="user-content-fn-beta">');
    expect(html).toContain("Beta <strong>note</strong>.");
    expect(html).toContain('href="#user-content-fnref-alpha"');
    expect(html).toContain("footnote-backref");
  });

  it("accepts empty-valued data properties produced by the MDX pipeline", () => {
    const tree = parseFootnotes("Text[^n].\n\n[^n]: Note.");
    visit(tree, "element", (node: any) => {
      if (node.properties?.dataFootnotes !== undefined) node.properties.dataFootnotes = "";
      if (node.properties?.dataFootnoteRef !== undefined) node.properties.dataFootnoteRef = "";
    });
    rehypeFootnotes()(tree);
    const html = toHtml(tree);
    expect(html).toContain('id="footnotes"');
    expect(html).toContain('<sup class="footnote-ref">');
    expect(html).toContain('class="footnote-link"');
    expect(html).toContain(">Footnotes</span>");
  });

  it("numbers definitions by first reference order, not label order", () => {
    const html = render("B first[^b], A second[^a].\n\n[^a]: Note A.\n[^b]: Note B.");
    expect(html).toMatch(/fn-b[^>]*data-footnote-ref[^>]*>1<\/a>/);
    expect(html).toMatch(/fn-a[^>]*data-footnote-ref[^>]*>2<\/a>/);
    expect(html.indexOf('id="user-content-fn-b"')).toBeLessThan(
      html.indexOf('id="user-content-fn-a"'),
    );
  });

  it("keeps one list item and creates unique backlinks for repeated references", () => {
    const html = render("Once[^n], then again[^n].\n\n[^n]: Repeated note.");
    expect(html.match(/data-footnote-ref/g)).toHaveLength(2);
    expect(html.match(/<li id=/g)).toHaveLength(1);
    expect(html).toContain('id="user-content-fnref-n"');
    expect(html).toContain('id="user-content-fnref-n-2"');
    expect(html).toContain('href="#user-content-fnref-n-2"');
  });

  it("uses a hidden non-heading label so footnotes stay out of the TOC", () => {
    const html = render("Text[^n].\n\n[^n]: Note.");
    expect(html).toContain('id="footnote-label"');
    expect(html).toContain('class="sr-only"');
    expect(html).toContain(">Footnotes</span>");
    expect(html).not.toContain("<h2");
  });

  it("places the section before both the license and bibliography", () => {
    const tree = parseFootnotes("Text[^n].\n\n[^n]: Note.");
    tree.children.push(
      { type: "element", tagName: "p", properties: { className: ["post-license"] }, children: [] },
      { type: "element", tagName: "div", properties: { id: "refs" }, children: [] },
    );
    rehypeFootnotes()(tree);
    expect(tree.children
      .filter((node: any) => node.type === "element")
      .map((node: any) =>
        node.properties?.id ||
        node.properties?.className?.[0] ||
        node.tagName,
      )).toEqual(["p", "footnotes", "post-license", "refs"]);
  });

  it("does not change documents without footnotes", () => {
    expect(render("Plain **text**.")).toBe("<p>Plain <strong>text</strong>.</p>");
  });
});

const astroProcessor = createMarkdownProcessor({
  syntaxHighlight: { type: "shiki" },
  shikiConfig: { theme: "css-variables" },
  rehypePlugins: [rehypeCitationPlugin, rehypeLicense, rehypeFootnotes, rehypeHeadingLinks],
});

describe("Astro footnote pipeline", () => {
  it("renders before license/references and excludes its label from headings", async () => {
    const processor = await astroProcessor;
    const result = await processor.render(
      "## Main\n\nBody[^note] with a citation [@lamport1978time].\n\n[^note]: Footnote **content**.",
      {
        fileURL: new URL(`file://${process.cwd()}/src/pages/footnote-e2e.md`),
        frontmatter: { license: "MIT" },
      },
    );
    const html = result.code;
    expect(html).toContain('class="footnote-link"');
    expect(html).toContain("Footnote <strong>content</strong>.");
    expect(html.indexOf('id="footnotes"')).toBeLessThan(html.indexOf('class="post-license"'));
    expect(html.indexOf('class="post-license"')).toBeLessThan(html.indexOf('id="refs"'));
    expect(result.metadata.headings.map((heading) => heading.text)).toEqual(["Main"]);
  });
});
