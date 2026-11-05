/**
 * Files directly under src/content/blog/share are share posts. Astro's glob
 * loader includes that directory in their collection ids (for example,
 * `share/my-post`), while public URLs use the filename slug without it.
 */
export const SHARE_POST_PREFIX = "share/";

export function isSharePost(id: string): boolean {
  return id.startsWith(SHARE_POST_PREFIX);
}

/** Filename slug used in /posts/<slug>, /share/<slug> and attachment URLs. */
export function postSlug(id: string): string {
  return isSharePost(id) ? id.slice(SHARE_POST_PREFIX.length) : id;
}

export function postUrl(post: { id: string }): string {
  return `${isSharePost(post.id) ? "/share" : "/posts"}/${postSlug(post.id)}`;
}

export interface IndexPostLike {
  id: string;
  data: { redirect?: string | undefined };
}

/** Homepage title link: an optional redirect, otherwise the normal post URL. */
export function postIndexHref(post: IndexPostLike): string {
  return post.data.redirect?.trim() || postUrl(post);
}

export interface StandalonePostLike {
  id: string;
  data: { standalone?: boolean | undefined };
}

/** `standalone` is intentionally a frontmatter option for share posts only. */
export function isStandaloneShare(post: StandalonePostLike): boolean {
  return isSharePost(post.id) && post.data.standalone === true;
}
