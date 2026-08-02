import { visit } from "unist-util-visit";

// ── ```mermaid code blocks ─────────────────────────────────────────────────
//
// Syntax:
//
//   ```mermaid
//   graph TD
//     A --> B
//   ```
//
// The code block is replaced in-place by a raw `html` node:
//
//   <pre class="mermaid">…escaped diagram source…</pre>
//
// A client-side script (src/pages/posts/[slug].astro) then picks up the
// `pre.mermaid` elements and renders them with the mermaid library.
//
// The diagram source is HTML-escaped (& < > ") because the raw HTML is
// re-parsed by rehype-raw later in the pipeline; without escaping, mermaid
// syntax like `A --> B` or quoted labels would corrupt the markup. After
// re-parsing, `textContent` of the <pre> yields the original source again.
//
// This plugin runs before remark-rehype (and therefore before rehype-shiki),
// so the block is never treated as a code block for syntax highlighting.

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function remarkMermaid() {
  return (tree: any) => {
    visit(tree, "code", (node: any) => {
      if (node.lang !== "mermaid") return;
      node.type = "html";
      node.value = `<pre class="mermaid">${escapeHtml(node.value)}</pre>`;
      delete node.lang;
      delete node.meta;
    });
  };
}
