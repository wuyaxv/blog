import { visit } from "unist-util-visit";

// GFM (enabled by Astro) parses [^id] references and [^id]: definitions and
// remark-rehype already supplies ordered numbering, forward links and backlinks.
// This pass adds stable styling hooks and keeps the resulting section ahead of
// the license and bibliography. Its default hidden h2 is changed to a span so
// it neither enters the post TOC nor receives a heading self-anchor.

function addClass(node: any, className: string) {
  node.properties = node.properties ?? {};
  const existing = Array.isArray(node.properties.className)
    ? node.properties.className
    : typeof node.properties.className === "string"
      ? node.properties.className.split(/\s+/).filter(Boolean)
      : [];
  if (!existing.includes(className)) existing.push(className);
  node.properties.className = existing;
}

function isFootnoteSection(node: any): boolean {
  return node.type === "element" && (
    node.properties?.dataFootnotes !== undefined ||
    Object.hasOwn(node.properties ?? {}, "data-footnotes")
  );
}

function isFollowingBackmatter(node: any): boolean {
  if (node.type !== "element") return false;
  if (node.properties?.id === "refs") return true;
  const classes = node.properties?.className;
  return Array.isArray(classes) && classes.includes("post-license");
}

export function rehypeFootnotes(): (tree: any) => void {
  return (tree: any) => {
    const siblings: any[] = tree.children ?? [];
    const sectionIndex = siblings.findIndex(isFootnoteSection);
    if (sectionIndex < 0) return;

    const [section] = siblings.splice(sectionIndex, 1);
    section.properties = section.properties ?? {};
    section.properties.id ??= "footnotes";
    section.properties.ariaLabelledBy ??= "footnote-label";
    addClass(section, "footnotes");

    for (const child of section.children ?? []) {
      if (child.type !== "element" || child.properties?.id !== "footnote-label") continue;
      child.tagName = "span";
      addClass(child, "sr-only");
    }

    visit(section, "element", (node: any) => {
      if (node.properties?.dataFootnoteBackref !== undefined) {
        addClass(node, "footnote-backref");
      }
    });

    // citation.ts appends #refs and license.ts inserts its declaration before
    // it. Reinsert footnotes ahead of whichever backmatter block comes first.
    const backmatterIndex = siblings.findIndex(isFollowingBackmatter);
    siblings.splice(backmatterIndex >= 0 ? backmatterIndex : siblings.length, 0, section);

    visit(tree, "element", (node: any, _index: number | undefined, parent: any) => {
      if (node.properties?.dataFootnoteRef === undefined) return;
      addClass(node, "footnote-link");
      if (parent?.type === "element" && parent.tagName === "sup") {
        addClass(parent, "footnote-ref");
      }
    });
  };
}
