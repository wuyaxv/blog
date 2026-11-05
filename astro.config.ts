import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import node from "@astrojs/node";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkDirective from "remark-directive";
import { rehypeCitationPlugin, remarkEscapedAtPlugin } from "./src/lib/citation";
import { remarkGallery } from "./src/lib/figure";
import { remarkMermaid } from "./src/lib/mermaid";
import { rehypeHeadingLinks } from "./src/lib/heading";
import { rehypeLicense } from "./src/lib/license";
import { rehypeFootnotes } from "./src/lib/footnote";
import { remarkPseudocode } from "./src/lib/pseudocode";
import { rehypeTableScroll } from "./src/lib/table";
import { remarkPostImages } from "./src/lib/post-image";
import { remarkPostLinks } from "./src/lib/share";

// BUILD_MODE: "static" (default, Vercel-optimized) or "ssr" (self-hosted via Node.js)
const buildMode = process.env.BUILD_MODE || "static";
const isSSR = buildMode === "ssr";

export default defineConfig({
  site: "https://wuyaxv.dev",
  output: isSSR ? "server" : "static",
  adapter: isSSR ? node({ mode: "standalone" }) : vercel(),
  // Astro 7 defaults to the Sätteri markdown pipeline; this site depends on
  // remark/rehype plugins (citations, KaTeX, gallery, ...), so keep the
  // unified() pipeline (requires @astrojs/markdown-remark).
  markdown: {
    processor: unified(),
    shikiConfig: {
      theme: "css-variables",
    },
    remarkPlugins: [remarkEscapedAtPlugin, remarkMermaid, remarkPseudocode, remarkDirective, remarkGallery, remarkPostImages, remarkPostLinks],
    // License follows citations so it can precede #refs. Footnotes then move
    // ahead of both and turn their hidden heading into a non-TOC element.
    rehypePlugins: [rehypeCitationPlugin, rehypeLicense, rehypeFootnotes, rehypeHeadingLinks, rehypeTableScroll],
  },
  // Keep Astro 6 whitespace handling (HTML-aware compression) instead of
  // the Astro 7 JSX-style default, which can drop spaces between inline
  // elements.
  compressHTML: true,
  vite: {
    envPrefix: ["PUBLIC_"],
  },
  integrations: [
    mdx({
      remarkPlugins: [remarkMath, remarkEscapedAtPlugin, remarkMermaid, remarkPseudocode, remarkDirective, remarkGallery, remarkPostImages, remarkPostLinks],
      rehypePlugins: [rehypeKatex, rehypeCitationPlugin, rehypeLicense, rehypeFootnotes, rehypeHeadingLinks, rehypeTableScroll],
    }),
    // share pages are reachable only by direct link; keep them out of the
    // sitemap so they stay unlisted.
    sitemap({ filter: (page) => !page.includes("/share/") }),
  ],
});
