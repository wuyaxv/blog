import { visit } from "unist-util-visit";
import Slugger from "github-slugger";

// ── Heading self-anchor links ──────────────────────────────────────────────
//
// Makes every h2–h6 heading in post content a clickable self-anchor:
//
//   ## Foo  →  <h2 id="foo"><a class="heading-anchor" href="#foo"
//              aria-label="Link to this section">Foo</a></h2>
//
// - Ids are computed with github-slugger over all h1–h6 headings in document
//   order, one Slugger per file, so they match the slugs Astro collects for
//   the TOC (Astro's rehypeHeadingIds runs after this plugin, keeps existing
//   string ids, and slugs the remaining headings with its own github-slugger).
// - h1 headings are still slugged (to keep dedup counters in sync) but are
//   never wrapped.
// - A heading that already has a string id keeps it; the anchor href points
//   at that existing id.
// - Idempotent: headings already containing a.heading-anchor are not wrapped
//   again (plugins may run twice under MDX).
// - The § marker on h2 is pure CSS (::before in global.css) so it never leaks
//   into the heading text Astro collects for the TOC.

// ── Helpers ────────────────────────────────────────────────────────────────

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

// Plain text of a heading: recursive walk collecting text node values only.
function collectText(node: any): string {
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(collectText).join("");
}

function hasHeadingAnchor(node: any): boolean {
  return (node.children ?? []).some(
    (child: any) =>
      child.type === "element" &&
      child.tagName === "a" &&
      Array.isArray(child.properties?.className) &&
      child.properties.className.includes("heading-anchor"),
  );
}

// ── Rehype plugin ──────────────────────────────────────────────────────────

export function rehypeHeadingLinks(): (tree: any) => void {
  return (tree: any) => {
    // One slugger per transformed file (not module scope) so dedup counters
    // stay in sync with Astro's per-file github-slugger pass.
    const slugger = new Slugger();

    visit(tree, "element", (node: any) => {
      if (!HEADING_TAGS.has(node.tagName)) return;

      const text = collectText(node);
      node.properties = node.properties ?? {};
      const hasId = typeof node.properties.id === "string";
      // Slug every id-less heading h1–h6 in document order — even h1, which
      // is skipped below — mirroring Astro's slugger consumption.
      const slug = hasId ? node.properties.id : slugger.slug(text);

      if (node.tagName === "h1") return;
      if (!hasId) node.properties.id = slug;
      if (hasHeadingAnchor(node)) return;

      node.children = [
        {
          type: "element",
          tagName: "a",
          properties: {
            className: ["heading-anchor"],
            href: `#${slug}`,
            ariaLabel: "Link to this section",
          },
          children: node.children,
        },
      ];
    });
  };
}
