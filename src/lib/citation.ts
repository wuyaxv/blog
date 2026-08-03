import { readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

interface BibEntry {
  type: string;
  author: string;
  title: string;
  journal?: string;
  booktitle?: string;
  volume?: string;
  number?: string;
  pages?: string;
  year: string;
  publisher?: string;
  edition?: string;
  url?: string;
}

// ── BibTeX parsing ─────────────────────────────────────────────────────────

const FIELD_RE = /\b(\w+)\s*=\s*[{"]([^}"]+)[}"]/gm;
const ENTRY_RE =
  /@(\w+)\s*\{\s*([^,]+),\s*([\s\S]*?)\}(?=\s*(?:@|\s*$))/g;

export function parseBibtex(content: string): Map<string, BibEntry> {
  const entries = new Map<string, BibEntry>();
  content = content.replace(/^\s*%.*$/gm, "");
  const regex = new RegExp(ENTRY_RE.source, ENTRY_RE.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const type = match[1].toLowerCase();
    const key = match[2].trim().toLowerCase();
    const body = match[3];
    const entry: BibEntry = { type, author: "", title: "", year: "" };
    const fieldRegex = new RegExp(FIELD_RE.source, FIELD_RE.flags);
    let fm: RegExpExecArray | null;
    while ((fm = fieldRegex.exec(body)) !== null) {
      const field = fm[1].trim().toLowerCase();
      const value = fm[2].trim();
      switch (field) {
        case "author":
          entry.author = value;
          break;
        case "title":
          entry.title = value.replace(/[{}]/g, "");
          break;
        case "journal":
          entry.journal = value;
          break;
        case "booktitle":
          entry.booktitle = value;
          break;
        case "volume":
          entry.volume = value;
          break;
        case "number":
          entry.number = value;
          break;
        case "pages":
          entry.pages = value;
          break;
        case "year":
          entry.year = value;
          break;
        case "publisher":
          entry.publisher = value;
          break;
        case "edition":
          entry.edition = value;
          break;
        case "url":
          entry.url = value;
          break;
      }
    }
    entries.set(key, entry);
  }
  return entries;
}

function loadEntries(): Map<string, BibEntry> {
  const bibPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../data/references.bib",
  );
  const bibRaw = readFileSync(bibPath, "utf-8");
  return parseBibtex(bibRaw);
}

// ── Path resolution ────────────────────────────────────────────────────────

const BLOG_ROOT = resolve(process.cwd(), "src/content/blog");

export function resolveBibPath(slug: string | null): string | null {
  if (slug === null) return join(BLOG_ROOT, "references.bib");
  if (!slug || slug.includes("/")) return null;
  const parts = slug.split("/");
  if (parts.some((p) => p === "..")) return null;
  return join(BLOG_ROOT, slug, "references.bib");
}

// ── File loading ───────────────────────────────────────────────────────────

export function loadBibFile(path: string): Map<string, BibEntry> | null {
  let content: string;
  try {
    content = readFileSync(path, "utf-8");
  } catch {
    return null;
  }
  if (!content.trim()) return new Map();
  try {
    const entries = parseBibtex(content);
    // Non-empty content with @entry patterns but zero parsed entries → malformed
    if (entries.size === 0 && /@\w+/i.test(content)) return null;
    return entries;
  } catch {
    return null;
  }
}

// ── Cascaded loading ───────────────────────────────────────────────────────

export function loadCascadedEntries(
  slug?: string | null,
): Map<string, BibEntry> {
  const merged = new Map<string, BibEntry>();

  const globalEntries = loadBibFile(resolve("src/data/references.bib"));
  if (globalEntries) {
    for (const [key, entry] of globalEntries) {
      merged.set(key, entry);
    }
  }

  if (BLOG_ROOT) {
    const blogEntries = loadBibFile(join(BLOG_ROOT, "references.bib"));
    if (blogEntries) {
      for (const [key, entry] of blogEntries) {
        merged.set(key, entry);
      }
    }
  }

  if (slug != null) {
    const perPostPath = resolveBibPath(slug);
    if (perPostPath) {
      const perPostEntries = loadBibFile(perPostPath);
      if (perPostEntries) {
        for (const [key, entry] of perPostEntries) {
          merged.set(key, entry);
        }
      }
    }
  }

  return merged;
}

// ── HTML utilities ─────────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getAuthorLastName(author: string): string {
  const authors = author.split(/\s+and\s+/);
  const lastNames = authors.map((a) => a.split(",")[0].trim());
  if (lastNames.length === 1) return lastNames[0];
  if (lastNames.length === 2) return `${lastNames[0]} & ${lastNames[1]}`;
  return `${lastNames[0]} et al.`;
}

function formatCitationHtml(
  entry: BibEntry,
  key: string,
  fmt: "paren" | "intext" | "yearonly",
): string {
  const author = getAuthorLastName(entry.author);
  const year = entry.year;
  let text: string;
  switch (fmt) {
    case "paren":
      text = `(${author}, ${year})`;
      break;
    case "intext":
      text = `${author} (${year})`;
      break;
    case "yearonly":
      text = `(${year})`;
      break;
  }
  return `<a href="#ref-${key}" class="citation-link">${text}</a>`;
}

// ── Bibliography generation ────────────────────────────────────────────────

function safeUrl(url: string): string | null {
  return /^https?:\/\//i.test(url) ? url : null;
}

function formatBibEntry(
  num: number,
  key: string,
  entry: BibEntry,
): string {
  const author = entry.author.replace(/\s+and\s+/g, ", ");
  const safeLink = entry.url ? safeUrl(entry.url) : null;
  const titleHtml = safeLink
    ? `<a href="${safeLink}" target="_blank" rel="noopener" class="bib-url"><i>${entry.title}</i></a>`
    : `<i>${entry.title}</i>`;

  let ref = `${author} (${entry.year}). ${titleHtml}.`;
  if (entry.journal) {
    ref += ` <i>${entry.journal}</i>`;
    if (entry.volume) ref += `, ${entry.volume}`;
    if (entry.number) ref += `(${entry.number})`;
    if (entry.pages) ref += `, ${entry.pages}`;
    ref += ".";
  } else if (entry.booktitle) {
    ref += ` In <i>${entry.booktitle}</i>`;
    if (entry.pages) ref += ` (pp. ${entry.pages})`;
    ref += ".";
  } else if (entry.publisher) {
    if (entry.edition) ref += ` (${entry.edition} ed.)`;
    ref += ` ${entry.publisher}.`;
  }
  return `<div class="csl-entry" id="ref-${key}">[${num}] ${ref}</div>`;
}

export function generateBibliography(
  cited: Map<string, number>,
  entries: Map<string, BibEntry>,
): string {
  const sorted = [...cited.entries()].sort((a, b) => a[1] - b[1]);
  const lines: string[] = [];
  for (const [key, num] of sorted) {
    const entry = entries.get(key);
    if (entry) lines.push(formatBibEntry(num, key, entry));
  }
  if (lines.length === 0) return "";
  return `<div id="refs" class="references csl-bib-body">\n${lines.join("\n")}\n</div>`;
}

// ── Highlight animation script ─────────────────────────────────────────────

const HIGHLIGHT_SCRIPT = `
<script>
(function(){function h(){var e=window.location.hash;if(!e||!e.match(/^#ref-/))return;var t=document.querySelector(e);if(!t)return;t.classList.add("citation-highlight");setTimeout(function(){t.classList.remove("citation-highlight")},2000)}window.addEventListener("DOMContentLoaded",function(){setTimeout(h,100)});window.addEventListener("hashchange",h);document.addEventListener("click",function(e){var t=e.target.closest("a.citation-link");if(!t)return;setTimeout(h,100)})})();
</script>`;

// ── Citation regex ─────────────────────────────────────────────────────────

const CITATION_RE =
  /\[(-?)@([^\]]+)\]|(?<=^|\s)@(\w[\w-]*)/g;

// Code samples must never produce citations; link text is skipped so a
// citation link can never nest inside another anchor.
const SKIPPED_TAG_NAMES = new Set(["pre", "code", "a"]);

function isSkippedElement(node: any): boolean {
  return node.type === "element" && SKIPPED_TAG_NAMES.has(node.tagName);
}

// ── Escaped "@" handling ───────────────────────────────────────────────────
//
// `\@` in a post must render a literal "@", never a citation. Markdown
// resolves the escape (`\@` → `@`) before the rehype stage, so the escape
// is detected here at the mdast stage by comparing text nodes against the
// raw source via position offsets: a source-escaped `@` becomes a
// private-use sentinel CITATION_RE cannot match, restored after processing.

const ESCAPED_AT_SENTINEL = "\uE000";

// CommonMark escapable ASCII punctuation.
const ASCII_PUNCT_RE = /^[!-/:-@[-`{-~]$/;

const ENTITY_RE = /^&(?:#[0-9]+|#[xX][0-9A-Fa-f]+|[A-Za-z][A-Za-z0-9]+);/;

function maskEscapedAts(node: any, source: string): void {
  const pos = node.position;
  if (!pos) return;
  const raw = source.slice(pos.start.offset, pos.end.offset);
  if (!raw.includes("\\@")) return;
  const value: string = node.value;
  const escapedIdx: number[] = [];

  // Joint scan of raw source and parsed value. Escapes and entities make
  // raw longer than value, so both pointers advance at their own pace.
  let r = 0;
  let v = 0;
  while (v < value.length && r < raw.length) {
    const rc = raw[r];
    const vc = value[v];
    if (
      rc === "\\" &&
      r + 1 < raw.length &&
      raw[r + 1] === vc &&
      ASCII_PUNCT_RE.test(vc)
    ) {
      // Backslash escape pair in the source → single value character.
      if (vc === "@") escapedIdx.push(v);
      r += 2;
      v += 1;
    } else if (rc === vc) {
      r += 1;
      v += 1;
    } else if (rc === "&") {
      // Character reference decodes to value char(s); skip it in raw.
      const m = ENTITY_RE.exec(raw.slice(r));
      if (m) {
        r += m[0].length;
        v += 1;
      } else {
        r += 1;
      }
    } else {
      // Desync fallback: advance the raw pointer until realignment.
      r += 1;
    }
  }

  if (escapedIdx.length === 0) return;
  const chars = value.split("");
  for (const i of escapedIdx) chars[i] = ESCAPED_AT_SENTINEL;
  node.value = chars.join("");
}

export function remarkEscapedAtPlugin(): (tree: any, vfile: any) => void {
  return (tree: any, vfile: any) => {
    const source = vfile?.value;
    if (typeof source !== "string" || !source.includes("\\@")) return;
    function walk(node: any) {
      if (node.type === "text") maskEscapedAts(node, source);
      if (node.children) {
        for (const child of node.children) walk(child);
      }
    }
    walk(tree);
  };
}

function restoreEscapedAts(node: any): void {
  if (
    (node.type === "text" || node.type === "raw") &&
    typeof node.value === "string" &&
    node.value.includes(ESCAPED_AT_SENTINEL)
  ) {
    node.value = node.value.split(ESCAPED_AT_SENTINEL).join("@");
  }
  if (node.children) {
    for (const child of node.children) restoreEscapedAts(child);
  }
}

// ── Key extraction helpers ─────────────────────────────────────────────────

function extractKeys(match: RegExpExecArray): string[] {
  const dash = match[1]; // "-" for [-@key]
  const bracketedKeys = match[2]; // "k1; @k2" for [@key] or [-@key]
  const intextKey = match[3]; // "k1" for @key (inline)

  if (dash === "-" && bracketedKeys !== undefined) {
    return [bracketedKeys.trim().toLowerCase()];
  } else if (bracketedKeys !== undefined) {
    return bracketedKeys
      .split(";")
      .map((k) => k.trim().replace(/^@/, "").toLowerCase());
  } else if (intextKey !== undefined) {
    return [intextKey.trim().toLowerCase()];
  }
  return [];
}

// ── Markdown string processor ──────────────────────────────────────────────

export function processCitations(
  markdown: string,
  options?: { postSlug?: string },
): string {
  const entries = options?.postSlug
    ? loadCascadedEntries(options.postSlug)
    : loadCascadedEntries();
  const cited = new Map<string, number>();
  let nextNum = 1;

  const processed = markdown.replace(
    new RegExp(CITATION_RE.source, "g"),
    (full: string, dash: string, keys: string, intextKey: string) => {
      if (dash === "-") {
        const key = keys.trim().toLowerCase();
        const entry = entries.get(key);
        if (entry) {
          if (!cited.has(key)) cited.set(key, nextNum++);
          return formatCitationHtml(entry, key, "yearonly");
        }
      } else if (keys !== undefined) {
        const keyList = keys
          .split(";")
          .map((k: string) => k.trim().replace(/^@/, "").toLowerCase());
        if (keyList.length === 1) {
          const entry = entries.get(keyList[0]);
          if (entry) {
            if (!cited.has(keyList[0])) cited.set(keyList[0], nextNum++);
            return formatCitationHtml(entry, keyList[0], "paren");
          }
        } else {
          const parts: string[] = [];
          for (const k of keyList) {
            const entry = entries.get(k);
            if (entry) {
              if (!cited.has(k)) cited.set(k, nextNum++);
              const author = getAuthorLastName(entry.author);
              const year = entry.year;
              parts.push(`<a href="#ref-${k}" class="citation-link">${author}, ${year}</a>`);
            }
          }
          if (parts.length > 0) return `(${parts.join("; ")})`;
        }
      } else if (intextKey !== undefined) {
        const key = intextKey.trim().toLowerCase();
        const entry = entries.get(key);
        if (entry) {
          if (!cited.has(key)) cited.set(key, nextNum++);
          return formatCitationHtml(entry, key, "intext");
        }
      }
      return full;
    },
  );

  if (cited.size > 0) {
    return processed + "\n\n" + generateBibliography(cited, entries);
  }
  return processed;
}

// ── Slug extraction ───────────────────────────────────────────────────────

function extractSlug(filePath: string): string | null {
  const blogMarker = "src/content/blog/";
  const idx = filePath.lastIndexOf(blogMarker);
  if (idx === -1) return null;
  const relativePath = filePath.slice(idx + blogMarker.length);
  return relativePath.replace(/\.\w+$/, "");
}

// ── Rehype plugin ──────────────────────────────────────────────────────────

export function rehypeCitationPlugin(): (tree: any, vfile: any) => void {
  return (tree: any, vfile: any) => {
    const slug = vfile?.path?.includes("src/content/blog")
      ? extractSlug(vfile.path)
      : null;
    const entries = loadCascadedEntries(slug);
    const citeRe = new RegExp(CITATION_RE.source, CITATION_RE.flags);

    let nextNum = 1;
    const numberAssignments = new Map<string, number>();

    // ── First pass: collect keys and assign numbers ─────────────────────────

    function collect(node: any) {
      if (isSkippedElement(node)) return;
      if (node.type === "text") {
        const regex = new RegExp(citeRe.source, citeRe.flags);
        let m: RegExpExecArray | null;
        while ((m = regex.exec(node.value)) !== null) {
          for (const k of extractKeys(m)) {
            if (entries.has(k) && !numberAssignments.has(k)) {
              numberAssignments.set(k, nextNum++);
            }
          }
        }
      }
      if (node.children) {
        for (const child of node.children) {
          collect(child);
        }
      }
    }
    collect(tree);

    // ── Second pass: replace text nodes with raw HTML ──────────────────────

    function renderCitation(m: RegExpExecArray): string | null {
      const dash = m[1];
      const bracketedKeys = m[2];
      const intextKey = m[3];

      if (dash === "-" && bracketedKeys !== undefined) {
        const key = bracketedKeys.trim().toLowerCase();
        const entry = entries.get(key);
        return entry ? formatCitationHtml(entry, key, "yearonly") : null;
      }
      if (bracketedKeys !== undefined) {
        const keyList = bracketedKeys
          .split(";")
          .map((k: string) => k.trim().replace(/^@/, "").toLowerCase());
        if (keyList.length === 1) {
          const entry = entries.get(keyList[0]);
          return entry ? formatCitationHtml(entry, keyList[0], "paren") : null;
        }
        const parts: string[] = [];
        for (const k of keyList) {
          const entry = entries.get(k);
          if (entry) {
            const author = getAuthorLastName(entry.author);
            const year = entry.year;
            parts.push(`<a href="#ref-${k}" class="citation-link">${escapeHtml(author)}, ${year}</a>`);
          }
        }
        return parts.length > 0 ? `(${parts.join("; ")})` : null;
      }
      if (intextKey !== undefined) {
        const key = intextKey.trim().toLowerCase();
        const entry = entries.get(key);
        return entry ? formatCitationHtml(entry, key, "intext") : null;
      }
      return null;
    }

    function replaceNodes(node: any) {
      if (isSkippedElement(node)) return;

      if (node.type === "text") {
        const regex = new RegExp(citeRe.source, citeRe.flags);
        let m: RegExpExecArray | null;
        let result = "";
        let lastIndex = 0;
        let didCite = false;

        while ((m = regex.exec(node.value)) !== null) {
          const html = renderCitation(m);
          if (html === null) continue;
          didCite = true;
          result += escapeHtml(node.value.slice(lastIndex, m.index)) + html;
          lastIndex = regex.lastIndex;
        }

        if (didCite) {
          result += escapeHtml(node.value.slice(lastIndex));
          node.type = "raw";
          node.value = result;
          delete node.children;
        }
      }

      if (node.children) {
        // Iterate forwards since we don't mutate the children array itself
        for (const child of node.children) {
          replaceNodes(child);
        }
      }
    }
    if (numberAssignments.size > 0) {
      replaceNodes(tree);

      // ── Append bibliography + highlight script ───────────────────────────

      tree.children.push({
        type: "raw",
        value:
          generateBibliography(numberAssignments, entries) + HIGHLIGHT_SCRIPT,
      } as any);
    }

    // Runs even without citations: escaped "@" sentinels must not leak.
    restoreEscapedAts(tree);
  };
}
