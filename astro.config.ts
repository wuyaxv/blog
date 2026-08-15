import { defineConfig } from "astro/config";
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
import { remarkPostImages } from "./src/lib/post-image";

// BUILD_MODE: "static" (default, Vercel-optimized) or "ssr" (self-hosted via Node.js)
const buildMode = process.env.BUILD_MODE || "static";
const isSSR = buildMode === "ssr";

export default defineConfig({
  site: "https://wuyaxv.dev",
  output: isSSR ? "server" : "static",
  adapter: isSSR ? node({ mode: "standalone" }) : vercel(),
  vite: {
    envPrefix: ["PUBLIC_"],
  },
  markdown: {
    shikiConfig: {
      theme: "css-variables",
    },
    remarkPlugins: [remarkEscapedAtPlugin, remarkMermaid, remarkDirective, remarkGallery, remarkPostImages],
    rehypePlugins: [rehypeCitationPlugin, rehypeHeadingLinks],
  },
  integrations: [
    mdx({
      remarkPlugins: [remarkMath, remarkEscapedAtPlugin, remarkMermaid, remarkDirective, remarkGallery, remarkPostImages],
      rehypePlugins: [rehypeKatex, rehypeCitationPlugin, rehypeHeadingLinks],
    }),
    sitemap(),
  ],
});
