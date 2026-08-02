import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { toHast } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";
import type { Root } from "mdast";
import { remarkMermaid } from "./mermaid";

function render(markdown: string): string {
  const processor = unified().use(remarkParse).use(remarkMermaid);
  const tree = processor.runSync(processor.parse(markdown));
  // The plugin emits a raw html node; in the real pipeline remark-rehype
  // keeps it (allowDangerousHtml) and rehype-raw parses it back into real
  // elements, mirrored here with allowDangerousHtml on both conversions.
  const hast = toHast(tree as Root, { allowDangerousHtml: true });
  return toHtml(hast, { allowDangerousHtml: true });
}

describe("remarkMermaid", () => {
  it("turns a mermaid code block into a <pre class=\"mermaid\"> with the source", () => {
    const html = render("```mermaid\ngraph TD\n  A --> B\n```");
    expect(html).toContain('<pre class="mermaid">');
    expect(html).toContain("graph TD");
    expect(html).toContain("</pre>");
    expect(html).not.toContain("<code");
  });

  it("HTML-escapes arrows, angle brackets, quotes and ampersands", () => {
    const html = render('```mermaid\ngraph TD\n  A --> B["A & B <tag>"]\n```');
    expect(html).toContain('A --&gt; B[&quot;A &amp; B &lt;tag&gt;&quot;]');
    expect(html).not.toContain("-->");
    expect(html).not.toContain("<tag>");
  });

  it("leaves non-mermaid code blocks untouched", () => {
    const html = render('```js\nconsole.log("hi");\n```');
    expect(html).not.toContain('class="mermaid"');
    expect(html).toContain('<code class="language-js">');
    expect(html).toContain("console.log");
  });
});
