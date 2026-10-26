import { visit } from "unist-util-visit";

// ── ```algorithm code blocks (algorithm2e-style pseudocode) ────────────────
//
// Syntax:
//
//   ```algorithm lineNumber
//   \begin{algorithm}[H]
//     \caption{Euclid's algorithm}
//     \KwIn{Two integers $a$ and $b$}
//     ...
//   \end{algorithm}
//   ```
//
// The code block is replaced in-place by a raw `html` node:
//
//   <pre class="pseudo">…escaped LaTeX source…</pre>
//
// A client-side script (src/pages/posts/[slug].astro) then renders these with
// pseudocode.js (KaTeX math backend), producing algorithm2e-style output:
// numbered caption, bold keywords, scope lines, etc.
//
// Rendering options can be toggled in the fence meta (they become data-*
// attributes, which pseudocode.js reads from the element):
//
//   lineNumber   line numbers in the left margin
//   scopeLines   vertical scope lines (like \SetAlgoLined)
//   noEnd        omit the "end" keywords that close blocks
//
// The source is HTML-escaped (& < > ") because the raw HTML is re-parsed by
// rehype-raw later in the pipeline; after re-parsing, `textContent` yields
// the original source again. Without JS (or on a parse error) the pre renders
// as an ordinary code block showing the source.

const LANGS = new Set(["algorithm", "pseudocode", "pseudo"]);

const META_OPTIONS: Record<string, string> = {
  linenumber: "data-line-number",
  scopelines: "data-scope-lines",
  noend: "data-no-end",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function remarkPseudocode() {
  return (tree: any) => {
    visit(tree, "code", (node: any) => {
      if (typeof node.lang !== "string" || !LANGS.has(node.lang.toLowerCase())) return;
      const dataAttrs = String(node.meta ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => META_OPTIONS[token.toLowerCase()])
        .filter(Boolean)
        .map((attr) => ` ${attr}="true"`)
        .join("");
      node.type = "html";
      node.value = `<pre class="pseudo"${dataAttrs}>${escapeHtml(node.value)}</pre>`;
      delete node.lang;
      delete node.meta;
    });
  };
}
