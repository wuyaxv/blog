import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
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
//    resolves to /posts/<slug> for publish posts and /share/<slug> for share
//    posts. share posts are rendered like normal posts but never appear in
//    listings, RSS or the sitemap — they exist only at their direct URL.
//
// 2. File attachments — a bare filename (with extension) as the link target:
//
//        [python implementation](verify.py)   // opens in the browser
//        [dataset](payload.zip)               // downloads
//
//    Lookup order: the post's own asset directory first
//    (src/content/blog/<post-slug>/verify.py → /<post-slug>/share/verify.py),
//    then the blog root (src/content/blog/verify.py → /share/verify.py).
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

const BLOG_ROOT = resolve(process.cwd(), "src/content/blog");
const POST_FILE_RE = /\.(md|mdx)$/;

// ── Status map ─────────────────────────────────────────────────────────────

/** slug → status ("publish" | "share" | "draft"), from every post's frontmatter. */
export function buildPostStatuses(root: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of readdirSync(root)) {
    if (!POST_FILE_RE.test(entry)) continue;
    const slug = entry.replace(POST_FILE_RE, "");
    let status = "publish"; // schema default
    try {
      const raw = readFileSync(join(root, entry), "utf-8");
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (m) {
        const fm = parseYaml(m[1]);
        if (fm && typeof fm.status === "string") status = fm.status;
      }
    } catch {
      // unreadable/invalid frontmatter: keep the default
    }
    map.set(slug, status);
  }
  return map;
}

let statusCache: Map<string, string> | null = null;

// In dev, caches must not go stale: posts, statuses and file references can
// appear or change while the server is running, so recompute on demand.
// (Production builds are one-shot, so memoizing there is safe.)
const DEV = process.env.NODE_ENV !== "production";

export function getPostStatuses(): Map<string, string> {
  if (DEV) return buildPostStatuses(BLOG_ROOT);
  if (!statusCache) statusCache = buildPostStatuses(BLOG_ROOT);
  return statusCache;
}

export function slugsWithStatus(status: string): string[] {
  return [...getPostStatuses().entries()]
    .filter(([, s]) => s === status)
    .map(([slug]) => slug);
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

/** Resolve a bare filename against the post's asset dir, then the blog root. */
export function resolveFileRef(postSlug: string, name: string, root = BLOG_ROOT): FileRef | null {
  const inPostDir = join(root, postSlug, name);
  if (existsSync(inPostDir)) {
    return { route: `${postSlug}/share/${name}`, absPath: inPostDir, postSlug, name };
  }
  const inBlogRoot = join(root, name);
  if (existsSync(inBlogRoot)) {
    return { route: `share/${name}`, absPath: inBlogRoot, postSlug, name };
  }
  return null;
}

/** Resolve a bare post slug to its URL, honouring status. */
export function resolvePostRef(
  name: string,
  statuses: Map<string, string> = getPostStatuses(),
): { url: string } | null {
  const status = statuses.get(name);
  if (status === "publish") return { url: `/posts/${name}` };
  // Share links are ALWAYS relative: whatever domain the reader is on
  // (localhost, the main blog, or the share domain), the link stays on it.
  if (status === "share") return { url: `/share/${name}` };
  return null; // draft or unknown
}

// ── Allowlist manifest (referenced files only) ─────────────────────────────

export interface ShareManifest {
  /** Files living in the blog root: route "share/<name>". */
  rootFiles: FileRef[];
  /** Files living in a post's asset dir: route "<slug>/share/<name>". */
  postFiles: FileRef[];
  warnings: string[];
}

const INLINE_LINK_RE = /\[[^\]]*\]\(([^)\s]+)\)/g; // [text](target)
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
  if (DEV) return buildShareManifest(BLOG_ROOT);
  if (!manifestCache) manifestCache = buildShareManifest(BLOG_ROOT);
  return manifestCache;
}

export function buildShareManifest(root: string): ShareManifest {
  const statuses = buildPostStatuses(root);
  const rootFiles = new Map<string, FileRef>();
  const postFiles = new Map<string, FileRef>();
  const warnings: string[] = [];

  for (const [slug, status] of statuses) {
    if (status === "draft") continue; // drafts leak nothing
    let source: string | null = null;
    for (const ext of [".md", ".mdx"]) {
      try {
        source = readFileSync(join(root, `${slug}${ext}`), "utf-8");
        break;
      } catch {
        // try next extension
      }
    }
    if (source === null) continue;
    for (const raw of candidateRefs(source)) {
      const ref = classifyRef(raw);
      if (!ref || ref.kind !== "file") continue;
      const resolved = resolveFileRef(slug, ref.name, root);
      if (!resolved) {
        warnings.push(`[share] "${ref.name}" referenced in ${slug} but not found`);
        continue;
      }
      const bucket = resolved.route.startsWith("share/") ? rootFiles : postFiles;
      bucket.set(resolved.route, resolved);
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
  statuses?: Map<string, string>;
  root?: string;
}

function rewriteTarget(
  rawUrl: string,
  postSlug: string,
  statuses: Map<string, string>,
  root: string,
  warnings: string[],
): { url: string; newTab: boolean } | null {
  const ref = classifyRef(rawUrl);
  if (!ref) return null;
  if (ref.kind === "post") {
    const resolved = resolvePostRef(ref.name, statuses);
    if (!resolved) {
      if (statuses.has(ref.name)) {
        warnings.push(`[share] ${postSlug}: link to draft post "${ref.name}" left as-is`);
      }
      return null;
    }
    // Share posts open in a new tab; publish posts navigate normally.
    return { url: resolved.url, newTab: statuses.get(ref.name) === "share" };
  }
  const file = resolveFileRef(postSlug, ref.name, root);
  if (!file) {
    warnings.push(
      `[share] ${postSlug}: file "${ref.name}" not found — looked in ` +
        `${join(root, postSlug, ref.name)} and ${join(root, ref.name)}`,
    );
    return null;
  }
  // Attachments (code, archives, ...) also open in a new tab.
  return { url: `/${file.route}`, newTab: true };
}

export function remarkPostLinks(deps: PluginDeps = {}) {
  const unknownPostWarnings = new Set<string>();
  return (tree: any, file: any) => {
    const statuses = deps.statuses ?? getPostStatuses();
    const root = deps.root ?? BLOG_ROOT;
    const postSlug: string | undefined = file?.basename
      ? String(file.basename).replace(POST_FILE_RE, "")
      : undefined;
    if (!postSlug) return; // not a markdown file with a filename
    if (!statuses.has(postSlug)) {
      // Silent skip is indistinguishable from a resolution bug — say why.
      if (!unknownPostWarnings.has(postSlug)) {
        unknownPostWarnings.add(postSlug);
        console.warn(
          `[share] ${postSlug}: not found in the blog collection, ` +
            "post/file links were NOT rewritten " +
            "(new post since the dev cache was built, or the file is not directly under src/content/blog)",
        );
      }
      return;
    }
    const warnings: string[] = [];

    // Inline links: [text](target)
    visit(tree, "link", (node: any) => {
      if (typeof node.url !== "string") return;
      const resolved = rewriteTarget(node.url, postSlug, statuses, root, warnings);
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
        const resolved = rewriteTarget(m[2], postSlug, statuses, root, warnings);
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
