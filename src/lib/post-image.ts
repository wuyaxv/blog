import { existsSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { visit } from "unist-util-visit";

// ── Post-local images + dark-mode variants ─────────────────────────────────
//
// Two conveniences for Markdown image syntax in blog posts:
//
// 1. Bare filenames resolve to the post's own asset directory.
//    In `2026-05-16-hello-world-en.md`, writing
//
//        ![diagram](hello.jpg)
//
//    resolves to `./2026-05-16-hello-world-en/hello.jpg` when that file
//    exists (the asset directory is named after the post file). If it does
//    not exist, the image is looked up next to the post file itself.
//
// 2. Automatic dark-mode variants via the `-dark` filename suffix.
//    If `hello-dark.jpg` exists next to the resolved light image, the image
//    is emitted twice inside a `<span class="theme-image">` wrapper:
//
//        <span class="theme-image">
//          <img src="hello.jpg"       class="theme-light" alt="...">
//          <img src="hello-dark.jpg"  class="theme-dark"  alt="...">
//        </span>
//
//    CSS (see global.css) shows exactly one of them based on the
//    `data-theme` attribute on <html>. Without a `-dark` file, the single
//    light image is used in both themes — authors only declare the light
//    version.
//
// Skipped: external URLs (http:, protocol-relative //), absolute paths
// (/...), data URIs, and URLs with query strings or fragments.
//
// The plugin is idempotent: re-running it on an already-transformed tree
// (MDX may run remark plugins twice) leaves the tree unchanged.

const NON_LOCAL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i;

function isLocalImageUrl(url: unknown): url is string {
  if (typeof url !== "string" || url === "") return false;
  if (NON_LOCAL_RE.test(url)) return false;
  if (url.includes("?") || url.includes("#")) return false;
  return true;
}

/** `a/b/hello.jpg` → `a/b/hello-dark.jpg`; null when there is no extension. */
function darkVariant(p: string): string | null {
  const ext = extname(p);
  if (!ext) return null;
  return `${p.slice(0, -ext.length)}-dark${ext}`;
}

function hasClass(node: any, cls: string): boolean {
  const className = node?.data?.hProperties?.className;
  return Array.isArray(className) && className.includes(cls);
}

export function remarkPostImages() {
  return (tree: any, file: any) => {
    const dir: string | undefined =
      file?.dirname ?? (file?.path ? dirname(file.path) : undefined);
    if (!dir) return;
    const base: string = file?.basename ?? basename(file.path);
    const postName = base.replace(/\.[^.]*$/, "");

    visit(tree, "image", (node: any, index: number | undefined, parent: any) => {
      if (!parent || index == null) return;
      if (!isLocalImageUrl(node.url)) return;
      // Already processed: dark/light halves, or an image inside the wrapper.
      if (hasClass(node, "theme-light") || hasClass(node, "theme-dark")) return;
      if (hasClass(parent, "theme-image")) return;

      const rel = node.url.replace(/^\.\//, "");

      let absPath: string;
      let newUrl: string;
      if (!rel.includes("/")) {
        // Bare filename: prefer the post's asset directory, fall back to
        // the file sitting next to the post.
        const inAssetDir = join(dir, postName, rel);
        if (existsSync(inAssetDir)) {
          absPath = inAssetDir;
          newUrl = `./${postName}/${rel}`;
        } else {
          absPath = join(dir, rel);
          newUrl = `./${rel}`;
        }
      } else {
        absPath = join(dir, rel);
        newUrl = node.url.startsWith("./") ? node.url : `./${rel}`;
      }

      node.url = newUrl;

      const darkAbs = darkVariant(absPath);
      const darkUrl = darkAbs ? darkVariant(newUrl) : null;
      if (!darkAbs || !darkUrl || !existsSync(darkAbs)) return;

      const lightImg = {
        ...node,
        data: {
          ...(node.data ?? {}),
          hProperties: {
            ...(node.data?.hProperties ?? {}),
            className: ["theme-light"],
          },
        },
      };
      const darkImg = {
        ...node,
        url: darkUrl,
        data: {
          ...(node.data ?? {}),
          hProperties: {
            ...(node.data?.hProperties ?? {}),
            className: ["theme-dark"],
          },
        },
      };
      parent.children[index] = {
        type: "paragraph",
        data: { hName: "span", hProperties: { className: ["theme-image"] } },
        children: [lightImg, darkImg],
      };
    });
  };
}
