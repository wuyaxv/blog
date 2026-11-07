import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { unified } from "unified";
import remarkParse from "remark-parse";
import { visit } from "unist-util-visit";
import { parse as parseYaml } from "yaml";

// ── Cross-post links & shared attachments ──────────────────────────────────
//
// Two markdown conveniences resolved at build time:
//
// 1. Post references — a bare post slug as the link target:
//
//        [some theorem](2026-04-13-math-description)      // inline link
//        [the published post][2026-09-16-article-published] // ref-style link
//
//    resolves to /posts/<slug> for publish posts and /share/<slug> for posts
//    stored directly in src/content/share. Share posts are rendered like
//    normal posts but never appear in listings, RSS or the sitemap.
//
// 2. File attachments — a bare filename (with extension) as the link target:
//
//        [python implementation](verify.py)   // opens in the browser
//        [dataset](payload.zip)               // downloads
//
//    Lookup order: the post's own asset directory first, then its content
//    root. For a share post that means src/content/share/<post-slug>/
//    followed by src/content/share/; public posts keep using the blog
//    root. Attachment URLs retain their existing /<post-slug>/share/<file>
//    and /share/<file> shapes.
//
// Security model: an allowlist is built from what non-draft posts actually
// reference. Only those files get routes — an unreferenced test.py sitting in
// a blog directory has no route and cannot be downloaded. draft posts are
// excluded everywhere: no page, no links to them resolve, their asset-dir
// files are unreachable. Names containing path separators, `..`, leading
// dots or URL syntax are rejected outright.
//
// The remark plugin below rewrites the link URLs in post content; the routes
// (src/pages/share/[name].astro, src/pages/share/[name].ts,
// src/pages/[post]/share/[file].ts) serve the allowlisted posts and files.

const CONTENT_ROOT = resolve(process.cwd(), "src/content");
const SHARE_SOURCE_PREFIX = "share/";
const POST_FILE_RE = /\.(md|mdx)$/;

function isShareSource(id: string): boolean {
  return id.startsWith(SHARE_SOURCE_PREFIX);
}

function sourceSlug(id: string): string {
  return isShareSource(id) ? id.slice(SHARE_SOURCE_PREFIX.length) : id;
}

// ── Post sources & status map ───────────────────────────────────────────────

export type PostStatus = "publish" | "share" | "draft";

interface PostSource {
  /** Internal source id: `<slug>` (blog) or `share/<slug>` (share). */
  id: string;
  status: PostStatus;
  filePath: string;
}

/**
 * Read posts from parallel blog/ and share/ directories. Frontmatter controls
 * only publish/draft; sharing is derived exclusively from the source location.
 * Internal source ids use share/<slug> only to distinguish the two roots.
 */
function findPostSources(root: string): PostSource[] {
  const sources: PostSource[] = [];
  for (const collection of ["blog", "share"] as const) {
    const shared = collection === "share";
    const dir = join(root, collection);
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue; // either content directory may be empty or not exist yet
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (!entry.isFile() || !POST_FILE_RE.test(entry.name)) continue;
      const filePath = join(dir, entry.name);
      let draft = false;
      try {
        const raw = readFileSync(filePath, "utf-8");
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (m) {
          const fm = parseYaml(m[1]);
          draft = fm?.status === "draft";
        }
      } catch {
        // Astro's schema reports malformed frontmatter; keep links conservative.
      }
      const slug = entry.name.replace(POST_FILE_RE, "");
      const id = shared ? `${SHARE_SOURCE_PREFIX}${slug}` : slug;
      const status: PostStatus = draft ? "draft" : shared ? "share" : "publish";
      sources.push({ id, status, filePath });
    }
  }
  return sources;
}

/** Internal source id → effective status (sharing comes from the directory). */
export function buildPostStatuses(root: string): Map<string, PostStatus> {
  return new Map(findPostSources(root).map((post) => [post.id, post.status]));
}

let statusCache: Map<string, PostStatus> | null = null;

// In dev, caches must not go stale: posts, statuses and file references can
// appear or change while the server is running, so recompute on demand.
// (Production builds are one-shot, so memoizing there is safe.)
const DEV = process.env.NODE_ENV !== "production";

export function getPostStatuses(): Map<string, PostStatus> {
  if (DEV) return buildPostStatuses(CONTENT_ROOT);
  if (!statusCache) statusCache = buildPostStatuses(CONTENT_ROOT);
  return statusCache;
}

export function slugsWithStatus(status: PostStatus): string[] {
  return [...getPostStatuses().entries()]
    .filter(([, s]) => s === status)
    .map(([id]) => sourceSlug(id));
}

// ── Target classification & resolution ─────────────────────────────────────

/** A bare reference: no path separators, no URL syntax, not a fragment/query. */
export function classifyRef(raw: string): { kind: "file" | "post"; name: string } | null {
  let name = raw.trim();
  if (name.startsWith("./")) name = name.slice(2);
  if (name === "" || name === "." || name === "..") return null;
  if (name.includes("..")) return null; // traversal
  if (/[\\/]/.test(name)) return null; // no directories
  if (/^[a-z][a-z0-9+.-]*:/i.test(name)) return null; // scheme (http:, mailto:, ...)
  if (/^[#?]/.test(name)) return null;
  if (name.startsWith(".")) return null; // hidden files (.env, .git, ...)
  try {
    name = decodeURIComponent(name);
  } catch {
    return null;
  }
  if (/\.[^.]+$/.test(name)) return { kind: "file", name }; // has an extension
  return { kind: "post", name };
}

export interface FileRef {
  /** URL path without leading slash: "share/x.py" or "<post>/share/x.py". */
  route: string;
  /** Absolute path on disk. */
  absPath: string;
  /** Slug of the referencing post (used to pick the route shape). */
  postSlug: string;
  name: string;
}

/** Resolve a bare filename against the post's asset dir, then its content root. */
export function resolveFileRef(postId: string, name: string, root = CONTENT_ROOT): FileRef | null {
  const slug = sourceSlug(postId);
  const shared = isShareSource(postId);
  const sourcePath = shared ? postId : `blog/${postId}`;
  const inPostDir = join(root, sourcePath, name);
  if (existsSync(inPostDir)) {
    return { route: `${slug}/share/${name}`, absPath: inPostDir, postSlug: slug, name };
  }

  const contentRoot = join(root, shared ? "share" : "blog", name);
  if (existsSync(contentRoot)) {
    return { route: `share/${name}`, absPath: contentRoot, postSlug: slug, name };
  }
  // Existing share posts may still reference a common file in the blog root.
  const blogRootFile = join(root, "blog", name);
  if (shared && existsSync(blogRootFile)) {
    return { route: `share/${name}`, absPath: blogRootFile, postSlug: slug, name };
  }
  return null;
}

/** Resolve a bare post slug to its URL, honouring directory and draft status. */
export function resolvePostRef(
  name: string,
  statuses: Map<string, PostStatus> = getPostStatuses(),
): { url: string; status: PostStatus } | null {
  const id = statuses.has(name)
    ? name
    : statuses.has(`${SHARE_SOURCE_PREFIX}${name}`)
      ? `${SHARE_SOURCE_PREFIX}${name}`
      : name;
  const status = statuses.get(id);
  if (status === "publish") return { url: `/posts/${sourceSlug(id)}`, status };
  // Share links are ALWAYS relative: whatever domain the reader is on
  // (localhost, the main blog, or the share domain), the link stays on it.
  if (status === "share") return { url: `/share/${sourceSlug(id)}`, status };
  return null; // draft or unknown
}

// ── Allowlist manifest (referenced files only) ─────────────────────────────

export interface ShareManifest {
  /** Common files in the blog root or share/: route "share/<name>". */
  rootFiles: FileRef[];
  /** Files living in a post's asset dir: route "<slug>/share/<name>". */
  postFiles: FileRef[];
  warnings: string[];
}

const REF_LINK_RE = /\[([^\]\n]+)\]\[([^\]\n]+)\]/g; // [text][label]

function* candidateRefs(markdown: string): Generator<string> {
  // Parse properly first (covers inline links), then regex the text for
  // reference-style links without definitions (which remark parses as text).
  try {
    const tree = unified().use(remarkParse).parse(markdown);
    yield* (function* walk(node: any): Generator<string> {
      if (node.type === "link" && typeof node.url === "string") yield node.url;
      for (const child of node.children ?? []) yield* walk(child);
    })(tree as any);
  } catch {
    // fall through to regexes
  }
  for (const m of markdown.matchAll(REF_LINK_RE)) yield m[2];
}

let manifestCache: ShareManifest | null = null;

/** Every file referenced by at least one non-draft post. */
export function getShareManifest(): ShareManifest {
  if (DEV) return buildShareManifest(CONTENT_ROOT);
  if (!manifestCache) manifestCache = buildShareManifest(CONTENT_ROOT);
  return manifestCache;
}

function allowlistFile(bucket: Map<string, FileRef>, file: FileRef) {
  const existing = bucket.get(file.route);
  if (existing && existing.absPath !== file.absPath) {
    throw new Error(
      `[share] Attachment route collision at /${file.route}:\n` +
        `  ${existing.absPath}\n  ${file.absPath}\n` +
        "Rename one file or move it to a non-conflicting post asset directory.",
    );
  }
  bucket.set(file.route, file);
}

export function buildShareManifest(root: string): ShareManifest {
  const rootFiles = new Map<string, FileRef>();
  const postFiles = new Map<string, FileRef>();
  const warnings: string[] = [];

  for (const post of findPostSources(root)) {
    if (post.status === "draft") continue; // drafts leak nothing
    let source: string;
    try {
      source = readFileSync(post.filePath, "utf-8");
    } catch {
      continue;
    }
    for (const raw of candidateRefs(source)) {
      const ref = classifyRef(raw);
      if (!ref || ref.kind !== "file") continue;
      const resolved = resolveFileRef(post.id, ref.name, root);
      if (!resolved) {
        warnings.push(`[share] "${ref.name}" referenced in ${post.id} but not found`);
        continue;
      }
      const bucket = resolved.route.startsWith("share/") ? rootFiles : postFiles;
      allowlistFile(bucket, resolved);
    }
  }
  return { rootFiles: [...rootFiles.values()], postFiles: [...postFiles.values()], warnings };
}

/** Test hook: drop memoized state. */
export function resetShareCaches() {
  statusCache = null;
  manifestCache = null;
}

// ── Content types ──────────────────────────────────────────────────────────

const TEXT_EXTENSIONS = new Set([
  "txt", "md", "py", "js", "mjs", "ts", "jsx", "tsx", "c", "h", "cc", "cpp",
  "rs", "go", "java", "kt", "rb", "pl", "lua", "sh", "bash", "zsh", "fish",
  "sql", "css", "json", "yaml", "yml", "toml", "ini", "cfg", "conf", "csv",
  "xml", "svg", "bib", "tex", "diff", "patch", "log", "html", "htm",
]);

export function contentHeaders(name: string): Record<string, string> {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  if (TEXT_EXTENSIONS.has(ext)) {
    // text/plain (even for html/svg) so the browser shows the source instead
    // of executing markup on this origin.
    return {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    };
  }
  const encoded = encodeURIComponent(name).replace(/'/g, "%27");
  return {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`,
    "X-Content-Type-Options": "nosniff",
  };
}

// ── Remark plugin: rewrite link targets ────────────────────────────────────

interface PluginDeps {
  statuses?: Map<string, PostStatus>;
  root?: string;
}

function rewriteTarget(
  rawUrl: string,
  postId: string,
  statuses: Map<string, PostStatus>,
  root: string,
  warnings: string[],
): { url: string; newTab: boolean } | null {
  const ref = classifyRef(rawUrl);
  if (!ref) return null;
  if (ref.kind === "post") {
    const resolved = resolvePostRef(ref.name, statuses);
    if (!resolved) {
      if (statuses.has(ref.name) || statuses.has(`${SHARE_SOURCE_PREFIX}${ref.name}`)) {
        warnings.push(`[share] ${postId}: link to draft post "${ref.name}" left as-is`);
      }
      return null;
    }
    // Share posts open in a new tab; publish posts navigate normally.
    return { url: resolved.url, newTab: resolved.status === "share" };
  }
  const file = resolveFileRef(postId, ref.name, root);
  if (!file) {
    const shared = isShareSource(postId);
    const sourcePath = shared ? postId : `blog/${postId}`;
    const contentRoot = join(root, shared ? "share" : "blog");
    warnings.push(
      `[share] ${postId}: file "${ref.name}" not found — looked in ` +
        `${join(root, sourcePath, ref.name)} and ${join(contentRoot, ref.name)}`,
    );
    return null;
  }
  // Notebooks get a static reader page; the original attachment route remains
  // available for downloading the source JSON. Other attachments retain their
  // direct URLs. Both open in a new tab.
  const url = file.name.toLowerCase().endsWith(".ipynb")
    ? `/share/notebook/${file.route}`
    : `/${file.route}`;
  return { url, newTab: true };
}

function postIdFromVfile(file: any, root: string): string | undefined {
  if (file?.path) {
    const rel = relative(root, String(file.path));
    if (rel && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) {
      const id = rel.split(sep).join("/").replace(POST_FILE_RE, "");
      return id.startsWith("blog/") ? id.slice("blog/".length) : id;
    }
  }
  return file?.basename
    ? basename(String(file.basename)).replace(POST_FILE_RE, "")
    : undefined;
}

export function remarkPostLinks(deps: PluginDeps = {}) {
  const unknownPostWarnings = new Set<string>();
  return (tree: any, file: any) => {
    const statuses = deps.statuses ?? getPostStatuses();
    const root = deps.root ?? CONTENT_ROOT;
    const postId = postIdFromVfile(file, root);
    if (!postId) return; // not a markdown file with a filename
    if (!statuses.has(postId)) {
      // Silent skip is indistinguishable from a resolution bug — say why.
      if (!unknownPostWarnings.has(postId)) {
        unknownPostWarnings.add(postId);
        console.warn(
          `[share] ${postId}: not found in a content collection, ` +
            "post/file links were NOT rewritten " +
            "(the file is outside src/content/blog and src/content/share)",
        );
      }
      return;
    }
    const warnings: string[] = [];

    // Inline links: [text](target)
    visit(tree, "link", (node: any) => {
      if (typeof node.url !== "string") return;
      const resolved = rewriteTarget(node.url, postId, statuses, root, warnings);
      if (!resolved) return;
      node.url = resolved.url;
      if (resolved.newTab) {
        node.data = node.data ?? {};
        node.data.hProperties = {
          ...(node.data.hProperties ?? {}),
          target: "_blank",
          rel: "noopener noreferrer",
        };
      }
    });

    // Reference-style links without definitions arrive as plain text:
    // split [text][label] out of text nodes when the label resolves.
    visit(tree, "text", (node: any, index: any, parent: any) => {
      if (typeof index !== "number" || !parent) return;
      if (parent.type === "link" || parent.type === "linkReference") return;
      const value: string = node.value;
      if (!value.includes("][")) return;

      const parts: any[] = [];
      let last = 0;
      let matched = false;
      for (const m of value.matchAll(REF_LINK_RE)) {
        const resolved = rewriteTarget(m[2], postId, statuses, root, warnings);
        if (!resolved) continue; // leave the literal text alone
        matched = true;
        if (m.index > last) parts.push({ type: "text", value: value.slice(last, m.index) });
        parts.push({
          type: "link",
          title: null,
          url: resolved.url,
          data: resolved.newTab
            ? { hProperties: { target: "_blank", rel: "noopener noreferrer" } }
            : undefined,
          children: [{ type: "text", value: m[1] }],
        });
        last = m.index + m[0].length;
      }
      if (!matched) return;
      if (last < value.length) parts.push({ type: "text", value: value.slice(last) });
      parent.children.splice(index, 1, ...parts);
      return index + parts.length; // skip re-visiting inserted nodes
    });

    for (const w of warnings) console.warn(w);
  };
}
