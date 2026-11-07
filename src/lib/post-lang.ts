/**
 * Bilingual mirror pairing for blog and share posts.
 *
 * Naming convention: a Chinese post and its English mirror share the same
 * base id (date + slug); the English version appends `-en`:
 *   zh: 2026-05-16-hello-world    (lang: "zh" or omitted)
 *   en: 2026-05-16-hello-world-en (lang: "en")
 */

export type PostLang = "zh" | "en";

export interface PostLangLike {
  id: string;
  collection?: "blog" | "share" | undefined;
  data: { lang?: PostLang | undefined };
}

/** Unique map key even when blog/ and share/ contain the same filename. */
export function postKey(post: PostLangLike): string {
  return `${post.collection ?? "blog"}:${post.id}`;
}

/** Effective language of a post (frontmatter `lang`, defaulting to zh). */
export function postLang(post: PostLangLike): PostLang {
  return post.data.lang === "en" ? "en" : "zh";
}

/**
 * Base id shared by both mirrors of a bilingual pair. The `-en` suffix is
 * stripped only from English posts — a Chinese post keeps its id as-is.
 * Collection names are excluded, allowing public/share cross-pairing.
 */
export function basePostId(post: PostLangLike): string {
  return postLang(post) === "en" ? post.id.replace(/-en$/, "") : post.id;
}

/**
 * Map of collection-qualified post key → mirror key for every post that has
 * both a Chinese and an English version. Posts without a mirror are absent.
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
      mirrors.set(postKey(zh), postKey(en));
      mirrors.set(postKey(en), postKey(zh));
    }
  }
  return mirrors;
}
