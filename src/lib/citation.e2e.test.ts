import { describe, it, expect } from "vitest";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { rehypeCitationPlugin, remarkEscapedAtPlugin } from "./citation";

const processorPromise = createMarkdownProcessor({
  syntaxHighlight: { type: "shiki" },
  shikiConfig: { theme: "css-variables" },
  remarkPlugins: [remarkEscapedAtPlugin],
  rehypePlugins: [rehypeCitationPlugin],
});

async function renderPost(content: string): Promise<string> {
  const processor = await processorPromise;
  const result = await processor.render(content, {
    fileURL: new URL(`file://${process.cwd()}/src/pages/e2e.mdx`),
  });
  return result.code;
}

describe("citation pipeline (Astro markdown processor)", () => {
  it("renders @decorator in code blocks while citing in prose", async () => {
    const html = await renderPost(
      "Citations work [@lamport1978time] here.\n\n" +
        "```python\n@dataclass\nclass Point:\n    x: int\n```\n",
    );
    expect(html).toContain("@dataclass");
    expect(html).toContain("citation-link");
    expect(html).toContain('id="refs"');
  });

  it("does not cite bib keys appearing inside code blocks", async () => {
    const html = await renderPost(
      "Real [@lamport1978time].\n\n" +
        "```markdown\nNot [@vaswani2017attention] here.\n```\n",
    );
    expect(html).toContain("@vaswani2017attention");
    expect(html).not.toContain("Vaswani");
    expect(html).not.toContain("ref-vaswani2017attention");
  });

  it("renders \\@citekey as literal text", async () => {
    const html = await renderPost("Mention \\@lamport1978time please.");
    expect(html).toContain("@lamport1978time");
    expect(html).not.toContain("citation-link");
  });
});
