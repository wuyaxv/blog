import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkDirective from "remark-directive";
import { toHast } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";
import type { Root } from "mdast";
import { remarkGallery } from "./figure";

function render(markdown: string): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkDirective)
    .use(remarkGallery);
  const tree = processor.runSync(processor.parse(markdown));
  return toHtml(toHast(tree as Root));
}

describe("remarkGallery", () => {
  it("turns multiple images on one line into a single gallery row", () => {
    const html = render(":::gallery\n![a](a.png) ![b](b.png)\n:::");
    expect(html).toContain('<figure class="gallery">');
    expect(html.match(/class="gallery-row"/g)).toHaveLength(1);
    expect(html.match(/class="gallery-item"/g)).toHaveLength(2);
    expect(html).toContain('<img src="a.png" alt="a">');
    expect(html).toContain('<img src="b.png" alt="b">');
  });

  it("uses non-empty alt text as per-image figcaption", () => {
    const html = render(":::gallery\n![图1](a.png) ![图2](b.png)\n:::");
    expect(html).toContain("<figcaption>图1</figcaption>");
    expect(html).toContain("<figcaption>图2</figcaption>");
  });

  it("omits per-image figcaption when alt is empty", () => {
    const html = render(":::gallery\n![](a.png)\n:::");
    expect(html).toContain('class="gallery-item"');
    expect(html).not.toMatch(/<figcaption>/);
  });

  it("renders the directive label as one overall figcaption", () => {
    const html = render(":::gallery[整体说明]\n![a](a.png) ![b](b.png)\n:::");
    expect(html).toContain('<figcaption class="gallery-caption">整体说明</figcaption>');
    expect(html.match(/<figcaption/g)).toHaveLength(3);
  });

  it("creates one row per paragraph", () => {
    const html = render(":::gallery\n![a](a.png) ![b](b.png)\n\n![c](c.png)\n:::");
    expect(html.match(/class="gallery-row"/g)).toHaveLength(2);
  });

  it("leaves regular image paragraphs untouched", () => {
    const html = render("![solo](x.png)");
    expect(html).not.toContain("gallery");
    expect(html).toContain('<img src="x.png" alt="solo">');
  });

  it("ignores non-gallery container directives", () => {
    const html = render(":::note\n![a](a.png)\n:::");
    expect(html).not.toContain('class="gallery"');
  });
});
