import { visit } from "unist-util-visit";

// ── Scrollable table wrapper ───────────────────────────────────────────────
//
// Wraps every table in post content in <div class="table-scroll"> so tables
// wider than the text column scroll horizontally instead of overflowing the
// page. On phones (WebKit/iOS in particular) an unclipped wide table makes
// the whole page pan sideways; the wrapper confines the overflow to the
// table itself.
//
// Two kinds of tables reach this plugin:
//
// - Parsed tables (markdown pipe tables): hast `element` nodes — wrap the
//   element directly.
// - Raw HTML tables (a hand-written <table> in a markdown file): remark-rehype
//   passes raw HTML through as `raw` nodes, so the element pass never sees
//   them. Each <table>…</table> in the raw string is wrapped textually; a
//   fixed-length lookbehind keeps already-wrapped tables (idempotency) from
//   being wrapped again.
//
// - `table { width: 100% }` keeps its full-width look when the content fits;
//   when cells can't wrap any further (long code tokens, many columns), the
//   table's min-content width exceeds the wrapper and the wrapper scrolls.
// - The scrollbar styling lives in global.css and shares the `pre` rules, so
//   table scrollbars look exactly like code-block scrollbars.
// - Idempotent: tables already inside a .table-scroll div are not wrapped
//   again (plugins may run twice under MDX).

const RAW_TABLE_RE = /(?<!<div class="table-scroll">)(<table[\s\S]*?<\/table>)/gi;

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

    visit(tree, "raw", (node: any, index: any, parent: any) => {
      if (typeof index !== "number" || !parent) return;
      const value: string = node.value ?? "";
      if (!/<table[\s>]/i.test(value)) return;

      parent.children[index] = {
        type: "raw",
        value: value.replace(
          RAW_TABLE_RE,
          '<div class="table-scroll">$1</div>',
        ),
      };
    });
  };
}
