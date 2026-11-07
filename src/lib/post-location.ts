/**
 * Public posts live in src/content/blog (collection "blog"); share posts live
 * in src/content/share (collection "share"). Both use their filename as the
 * public slug, so /share/<slug> URLs do not depend on the source directory.
 */
export interface PostLocationLike {
  id: string;
  collection?: "blog" | "share" | undefined;
}

export function isSharePost(post: PostLocationLike): boolean {
  return post.collection === "share";
}

/** Filename slug used in /posts/<slug>, /share/<slug> and attachment URLs. */
export function postSlug(post: PostLocationLike): string {
  return post.id;
}

export function postUrl(post: PostLocationLike): string {
  return `${isSharePost(post) ? "/share" : "/posts"}/${postSlug(post)}`;
}

export interface IndexPostLike extends PostLocationLike {
  data: { redirect?: string | undefined };
}

/** Homepage title link: an optional redirect, otherwise the normal post URL. */
export function postIndexHref(post: IndexPostLike): string {
  return post.data.redirect?.trim() || postUrl(post);
}

export interface StandalonePostLike extends PostLocationLike {
  data: { standalone?: boolean | undefined };
}

/** `standalone` is intentionally a frontmatter option for share posts only. */
export function isStandaloneShare(post: StandalonePostLike): boolean {
  return isSharePost(post) && post.data.standalone === true;
}
