import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import node from "@astrojs/node";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { rehypeCitationPlugin } from "./src/lib/citation";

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
    rehypePlugins: [rehypeCitationPlugin],
  },
  integrations: [
    mdx({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex, rehypeCitationPlugin],
    }),
    sitemap(),
  ],
});
