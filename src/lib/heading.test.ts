import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import { visit } from "unist-util-visit";
import { rehypeHeadingLinks } from "./heading";

function render(markdown: string): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkRehype)
    .use(rehypeHeadingLinks);
  const tree = processor.runSync(processor.parse(markdown));
  return toHtml(tree as any);
}

describe("rehypeHeadingLinks", () => {
  it("wraps an h2 in a self-anchor link with a slugged id", () => {
    const html = render("## Foo");
    expect(html).toContain('<h2 id="foo">');
    expect(html).toContain(
      '<a class="heading-anchor" href="#foo" aria-label="Link to this section">Foo</a>',
    );
  });

  it("wraps h3–h6 headings too", () => {
    const html = render("### Bar Baz\n\n#### Qux");
    expect(html).toContain('<h3 id="bar-baz">');
    expect(html).toContain('<a class="heading-anchor" href="#bar-baz"');
    expect(html).toContain('<h4 id="qux">');
    expect(html).toContain('<a class="heading-anchor" href="#qux"');
  });

  it("dedupes slugs for repeated heading text in document order", () => {
    const html = render("## Foo\n\n## Foo");
    expect(html).toContain('<h2 id="foo">');
    expect(html).toContain('<h2 id="foo-1">');
    expect(html).toContain('href="#foo-1"');
  });

  it("keeps h1 unwrapped but still counts it for slug dedup", () => {
    const html = render("# Foo\n\n## Foo");
    expect(html).toContain("<h1>Foo</h1>");
    expect(html).not.toMatch(/<h1[^>]*>\s*<a/);
    // h1 consumed the first "foo" slug, so the h2 gets the deduped one.
    expect(html).toContain('<h2 id="foo-1">');
  });

  it("preserves an existing id and points the anchor at it", () => {
    const withId = () => (tree: any) => {
      visit(tree, "element", (node: any) => {
        if (node.tagName === "h2") node.properties.id = "custom-id";
      });
    };
    const processor = unified()
      .use(remarkParse)
      .use(remarkRehype)
      .use(withId)
      .use(rehypeHeadingLinks);
    const tree = processor.runSync(processor.parse("## Foo"));
    const html = toHtml(tree as any);
    expect(html).toContain('<h2 id="custom-id">');
    expect(html).toContain('href="#custom-id"');
  });

  it("does not double-wrap when run twice", () => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkRehype)
      .use(rehypeHeadingLinks)
      .use(rehypeHeadingLinks);
    const tree = processor.runSync(processor.parse("## Foo"));
    const html = toHtml(tree as any);
    expect(html.match(/class="heading-anchor"/g)).toHaveLength(1);
    expect(html.match(/href="#foo"/g)).toHaveLength(1);
  });
});
