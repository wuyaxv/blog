import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";

const postSchema = z.object({
  title: z.string(),
  // Optional: undated posts (e.g. timeless notes) omit the date entirely —
  // no date is shown, list sorting places them after dated posts, and RSS
  // items omit pubDate. Filenames of undated posts have no date prefix.
  date: z.date().optional(),
  tag: z.enum(["tech", "life", "math"]),
  excerpt: z.string(),
  lang: z.enum(["zh", "en"]).default("zh"),
  showToc: z.boolean().default(true),
  // Sharing is determined by the collection's source directory. Non-draft
  // posts in src/content/share render at /share/<slug> and are never listed.
  status: z.enum(["publish", "draft"]).default("publish"),
  // Only meaningful for src/content/share: standalone pages drop the menu,
  // the "← Blog" back link and the footer, so readers cannot navigate from
  // the shared page to the rest of the blog. The language switch is kept
  // only when the mirror post is standalone too.
  standalone: z.boolean().default(false),
  // Homepage cards link directly to this URL instead of the post page.
  // The post itself and its /posts/<slug> route remain available.
  redirect: z.string().optional(),
  toc: z
    .array(
      z.object({
        id: z.string(),
        depth: z.number(),
        text: z.string(),
      })
    )
    .optional(),
  // Citekeys listed here appear in the reference list without an in-text
  // citation (web pages, blog posts, background reading, ...).
  nocite: z.array(z.string()).optional(),
  // Content license, rendered as a small-print line above the references
  // (see src/lib/license.ts): "CC BY-NC-SA 4.0", "MIT", "Apache-2.0", ...
  license: z.string().optional(),
});

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: postSchema,
});

const share = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/share" }),
  schema: postSchema,
});

export const collections = { blog, share };
