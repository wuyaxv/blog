import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import { remarkPseudocode } from "./pseudocode";

function render(markdown: string): string {
  const processor = unified()
    .use(remarkParse)
    .use(remarkPseudocode) // remark plugin: runs on mdast, before remark-rehype
    .use(remarkRehype, { allowDangerousHtml: true });
  const tree = processor.runSync(processor.parse(markdown));
  return toHtml(tree as any, { allowDangerousHtml: true });
}

const ALGO = "\\begin{algorithm}[H]\n\\caption{Test}\n\\KwIn{$n$}\n\\end{algorithm}";

describe("remarkPseudocode", () => {
  it("turns an ```algorithm fence into a <pre class='pseudo'>", () => {
    const html = render("```algorithm\n" + ALGO + "\n```");
    expect(html).toContain('<pre class="pseudo">');
    expect(html).toContain("\\begin{algorithm}");
    expect(html).toContain("\\caption{Test}");
  });

  it("accepts the pseudocode/pseudo aliases", () => {
    for (const lang of ["pseudocode", "pseudo"]) {
      const html = render("```" + lang + "\n" + ALGO + "\n```");
      expect(html, lang).toContain('<pre class="pseudo">');
    }
  });

  it("escapes HTML in the LaTeX source", () => {
    const html = render('```algorithm\n\\If{$a < b$ && $c > 0$}{"ok"}\n```');
    expect(html).toContain("&lt;");
    expect(html).toContain("&gt;");
    expect(html).toContain("&amp;&amp;");
    expect(html).toContain("&quot;ok&quot;");
    expect(html).not.toContain('{"ok"}');
  });

  it("maps fence meta options to data-* attributes", () => {
    const html = render("```algorithm lineNumber scopeLines noEnd\n" + ALGO + "\n```");
    expect(html).toContain('<pre class="pseudo" data-line-number="true" data-scope-lines="true" data-no-end="true">');
  });

  it("ignores unknown meta tokens", () => {
    const html = render("```algorithm bogus lineNumber\n" + ALGO + "\n```");
    expect(html).toContain('data-line-number="true"');
    expect(html).not.toContain("bogus");
  });

  it("leaves ordinary code blocks untouched", () => {
    const html = render("```python\nprint('hi')\n```");
    expect(html).not.toContain("pseudo");
    expect(html).toContain('<code class="language-python">');
  });

  it("is idempotent when run twice", () => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkPseudocode)
      .use(remarkPseudocode)
      .use(remarkRehype, { allowDangerousHtml: true });
    const tree = processor.runSync(processor.parse("```algorithm\n" + ALGO + "\n```"));
    const html = toHtml(tree as any, { allowDangerousHtml: true });
    expect(html.match(/class="pseudo"/g)).toHaveLength(1);
  });
});
