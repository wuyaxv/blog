import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { site as siteConfig } from "../config";
import { comparePosts } from "../lib/utils";
import { isSharePost } from "../lib/post-location";

export async function GET(context: { site: URL }) {
  const posts = (await getCollection("blog")).filter(
    (p) => p.data.status === "publish" && !isSharePost(p.id),
  );
  posts.sort(comparePosts);

  return rss({
    title: siteConfig.title,
    description: siteConfig.description,
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      ...(post.data.date ? { pubDate: post.data.date } : {}), // undated posts: no pubDate
      description: post.data.excerpt,
      link: `/posts/${post.id}`,
    })),
    customData: `<language>zh-cn</language>`,
  });
}
