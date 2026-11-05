import { postSlug } from "./post-location";

/**
 * Bilingual mirror pairing for blog posts.
 *
 * Naming convention: a Chinese post and its English mirror share the same
 * base id (date + slug); the English version appends `-en`:
 *   zh: 2026-05-16-hello-world    (lang: "zh" or omitted)
 *   en: 2026-05-16-hello-world-en (lang: "en")
 */

export type PostLang = "zh" | "en";

export interface PostLangLike {
  id: string;
  data: { lang?: PostLang | undefined };
}

/** Effective language of a post (frontmatter `lang`, defaulting to zh). */
export function postLang(post: PostLangLike): PostLang {
  return post.data.lang === "en" ? "en" : "zh";
}

/**
 * Base id shared by both mirrors of a bilingual pair. The `-en` suffix is
 * stripped only from English posts — a Chinese post keeps its id as-is.
 */
export function basePostId(post: PostLangLike): string {
  // The share directory is a visibility boundary, not part of the filename
  // slug, so moving a mirror into or out of it does not break pairing.
  const id = postSlug(post.id);
  return postLang(post) === "en" ? id.replace(/-en$/, "") : id;
}

/**
 * Map of post id → mirror post id for every post that has both a Chinese
 * and an English version. Posts without a mirror are absent from the map.
 */
export function buildMirrorMap<T extends PostLangLike>(
  posts: T[],
): Map<string, string> {
  const byBase = new Map<string, { zh?: T; en?: T }>();
  for (const post of posts) {
    const base = basePostId(post);
    const lang = postLang(post);
    const group = byBase.get(base) ?? {};
    group[lang] ??= post; // first post of each lang wins on duplicates
    byBase.set(base, group);
  }
  const mirrors = new Map<string, string>();
  for (const { zh, en } of byBase.values()) {
    if (zh && en) {
      mirrors.set(zh.id, en.id);
      mirrors.set(en.id, zh.id);
    }
  }
  return mirrors;
}
