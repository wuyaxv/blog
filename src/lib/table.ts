import { visit } from "unist-util-visit";

// ── Scrollable table wrapper ───────────────────────────────────────────────
//
// Wraps every table in post content in <div class="table-scroll"> so tables
// wider than the text column scroll horizontally instead of overflowing the
// page (body has overflow-x: hidden, so an overflowing table would otherwise
// be clipped and unreadable).
//
// - `table { width: 100% }` keeps its full-width look when the content fits;
//   when cells can't wrap any further (long code tokens, many columns), the
//   table's min-content width exceeds the wrapper and the wrapper scrolls.
// - The scrollbar styling lives in global.css and shares the `pre` rules, so
//   table scrollbars look exactly like code-block scrollbars.
// - Idempotent: tables already inside a .table-scroll div are not wrapped
//   again (plugins may run twice under MDX).

// ── Rehype plugin ──────────────────────────────────────────────────────────

export function rehypeTableScroll(): (tree: any) => void {
  return (tree: any) => {
    visit(tree, "element", (node: any, index: any, parent: any) => {
      if (node.tagName !== "table") return;
      if (typeof index !== "number" || !parent) return;

      const classes = parent.properties?.className;
      if (
        parent.tagName === "div" &&
        Array.isArray(classes) &&
        classes.includes("table-scroll")
      ) {
        return;
      }

      parent.children[index] = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-scroll"] },
        children: [node],
      };
    });
  };
}
