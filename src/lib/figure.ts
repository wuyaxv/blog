import { visit } from "unist-util-visit";

// ── :::gallery container directive ─────────────────────────────────────────
//
// Syntax (requires remark-directive registered before this plugin):
//
//   :::gallery[整体说明（可选）]
//   ![图1说明](a.png) ![图2说明](b.png)
//
//   ![图3说明](c.png)
//   :::
//
// - Each paragraph inside the container becomes one `.gallery-row`
//   (images on the same line sit side by side, flex layout).
// - Each image is wrapped in `<figure class="gallery-item">`; a non-empty
//   alt text is also rendered as that image's `<figcaption>`.
// - The directive label `[整体说明]` becomes one overall
//   `<figcaption class="gallery-caption">` for the whole gallery.
//
// Output HTML:
//
//   <figure class="gallery">
//     <div class="gallery-row">
//       <figure class="gallery-item"><img src="a.png" alt="图1说明"><figcaption>图1说明</figcaption></figure>
//       <figure class="gallery-item"><img src="b.png" alt="图2说明"><figcaption>图2说明</figcaption></figure>
//     </div>
//     <figcaption class="gallery-caption">整体说明</figcaption>
//   </figure>

function wrapImage(img: any): any {
  const children: any[] = [img];
  if (typeof img.alt === "string" && img.alt.trim() !== "") {
    children.push({
      type: "paragraph",
      data: { hName: "figcaption" },
      children: [{ type: "text", value: img.alt }],
    });
  }
  return {
    type: "paragraph",
    data: { hName: "figure", hProperties: { className: ["gallery-item"] } },
    children,
  };
}

export function remarkGallery() {
  return (tree: any) => {
    visit(tree, "containerDirective", (node: any) => {
      if (node.name !== "gallery") return;
      // Idempotency: already transformed (plugins may run twice under MDX).
      if (node.data?.hName) return;

      let captionChildren: any[] | null = null;
      const body: any[] = [];
      for (const child of node.children ?? []) {
        if (child.data?.directiveLabel) {
          captionChildren = child.children;
          continue;
        }
        body.push(child);
      }

      const rows: any[] = [];
      for (const child of body) {
        if (child.type === "paragraph") {
          rows.push({
            type: "paragraph",
            data: {
              hName: "div",
              hProperties: { className: ["gallery-row"] },
            },
            children: child.children.map((c: any) =>
              c.type === "image" ? wrapImage(c) : c,
            ),
          });
        } else {
          rows.push(child);
        }
      }

      if (captionChildren && captionChildren.length > 0) {
        rows.push({
          type: "paragraph",
          data: {
            hName: "figcaption",
            hProperties: { className: ["gallery-caption"] },
          },
          children: captionChildren,
        });
      }

      node.children = rows;
      node.data = {
        ...(node.data ?? {}),
        hName: "figure",
        hProperties: { className: ["gallery"] },
      };
    });
  };
}
