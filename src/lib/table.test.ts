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
});
