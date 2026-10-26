import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { site as siteConfig } from "../config";

export async function GET(context: { site: URL }) {
  const posts = (await getCollection("blog")).filter(
    (p) => p.data.status === "publish",
  );
  posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  return rss({
    title: siteConfig.title,
    description: siteConfig.description,
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.date,
      description: post.data.excerpt,
      link: `/posts/${post.id}`,
    })),
    customData: `<language>zh-cn</language>`,
  });
}
