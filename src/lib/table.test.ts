import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import { rehypeTableScroll } from "./table";

function render(markdown: string): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeTableScroll);
  const tree = processor.runSync(processor.parse(markdown));
  return toHtml(tree as any);
}

// Mirrors Astro's pipeline, which keeps raw HTML (hand-written tags in
// markdown) as raw hast nodes instead of dropping them.
function renderWithRawHtml(markdown: string, plugins = [rehypeTableScroll]): string {
  let processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true });
  for (const plugin of plugins) processor = processor.use(plugin);
  const tree = processor.runSync(processor.parse(markdown));
  return toHtml(tree as any, { allowDangerousHtml: true });
}

const TABLE_MD = `
| A | B |
|:--|--:|
| 1 | 2 |
`;

describe("rehypeTableScroll", () => {
  it("wraps a table in a .table-scroll div", () => {
    const html = render(TABLE_MD);
    expect(html).toContain('<div class="table-scroll"><table>');
    expect(html).toContain("</table></div>");
  });

  it("preserves the table's align attributes inside the wrapper", () => {
    const html = render(TABLE_MD);
    expect(html).toContain('<th align="left">A</th>');
    expect(html).toContain('<td align="right">2</td>');
  });

  it("does not double-wrap when run twice", () => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype)
      .use(rehypeTableScroll)
      .use(rehypeTableScroll);
    const tree = processor.runSync(processor.parse(TABLE_MD));
    const html = toHtml(tree as any);
    expect(html.match(/class="table-scroll"/g)).toHaveLength(1);
  });

  it("leaves non-table content untouched", () => {
    const html = render("Some `code` in a paragraph.");
    expect(html).not.toContain("table-scroll");
    expect(html).toContain("<p>Some <code>code</code> in a paragraph.</p>");
  });

  it("wraps a raw HTML table that bypasses markdown parsing", () => {
    const html = renderWithRawHtml(
      'Before.\n\n<table>\n  <tr><td>a</td></tr>\n</table>\n\nAfter.',
    );
    expect(html).toContain('<div class="table-scroll"><table>');
    expect(html).toContain("</table></div>");
  });

  it("wraps each raw table separately when one block holds several", () => {
    const html = renderWithRawHtml(
      "<table>\n  <tr><td>1</td></tr>\n</table>\n<p>between</p>\n<table>\n  <tr><td>2</td></tr>\n</table>",
    );
    expect(html.match(/class="table-scroll"/g)).toHaveLength(2);
    expect(html).toContain("<p>between</p>");
  });

  it("does not double-wrap raw tables when run twice", () => {
    const html = renderWithRawHtml(
      "<table>\n  <tr><td>a</td></tr>\n</table>",
      [rehypeTableScroll, rehypeTableScroll],
    );
    expect(html.match(/class="table-scroll"/g)).toHaveLength(1);
  });

  it("leaves raw HTML without tables untouched", () => {
    const html = renderWithRawHtml('<div class="note">hi</div>');
    expect(html).not.toContain("table-scroll");
    expect(html).toContain('<div class="note">hi</div>');
  });
});
