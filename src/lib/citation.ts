import { readFileSync } from "node:fs";
import { resolve, join } from "node:path";

interface BibEntry {
  type: string;
  author: string;
  title: string;
  year: string;
  journal?: string;
  booktitle?: string;
  volume?: string;
  number?: string;
  pages?: string;
  publisher?: string;
  edition?: string;
  url?: string;
  doi?: string;
  editor?: string;
  school?: string;
  institution?: string;
  organization?: string;
  howpublished?: string;
  note?: string;
  urldate?: string;
  series?: string;
  address?: string;
  month?: string;
}

// ── BibTeX parsing ─────────────────────────────────────────────────────────

const ENTRY_RE =
  /@(\w+)\s*\{\s*([^,]+),\s*([\s\S]*?)\}(?=\s*(?:@|\s*$))/g;

// Strip protective braces and collapse interior whitespace/newlines.
function cleanFieldValue(value: string): string {
  return value.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

// Scanner-based field parser. Unlike a flat regex it handles arbitrarily
// nested braces (`title = {{MapReduce}: Simplified ...}`), quoted values
// (`title = "..."`) and bare values (`year = 1978`).
function parseBibFields(body: string): Array<[string, string]> {
  const fields: Array<[string, string]> = [];
  let i = 0;
  const n = body.length;

  while (i < n) {
    // Skip separators between fields.
    while (i < n && /[\s,]/.test(body[i])) i++;
    const nameMatch = /^[A-Za-z][A-Za-z0-9_-]*/.exec(body.slice(i));
    if (!nameMatch) break;
    const name = nameMatch[0].toLowerCase();
    i += nameMatch[0].length;

    while (i < n && /\s/.test(body[i])) i++;
    if (body[i] !== "=") {
      // Not an assignment (stray token) — skip to the next comma.
      while (i < n && body[i] !== ",") i++;
      continue;
    }
    i++; // consume "="
    while (i < n && /\s/.test(body[i])) i++;

    let value = "";
    if (body[i] === "{") {
      // Braced value: scan with depth tracking so nested braces survive.
      let depth = 0;
      const start = i + 1;
      i++;
      while (i < n) {
        if (body[i] === "{") depth++;
        else if (body[i] === "}") {
          if (depth === 0) break;
          depth--;
        }
        i++;
      }
      value = body.slice(start, i);
      i++; // consume closing "}"
    } else if (body[i] === '"') {
      // Quoted value: braces may nest inside; a quote only closes at depth 0.
      const start = ++i;
      let depth = 0;
      while (i < n && (body[i] !== '"' || depth > 0)) {
        if (body[i] === "{") depth++;
        else if (body[i] === "}" && depth > 0) depth--;
        i++;
      }
      value = body.slice(start, i);
      i++; // consume closing quote
    } else {
      // Bare value (numbers, macros): runs to the next comma or "}".
      const start = i;
      while (i < n && body[i] !== "," && body[i] !== "}") i++;
      value = body.slice(start, i).trim();
    }
    fields.push([name, cleanFieldValue(value)]);
  }
  return fields;
}

export function parseBibtex(content: string): Map<string, BibEntry> {
  const entries = new Map<string, BibEntry>();
  content = content.replace(/^\s*%.*$/gm, "");
  const regex = new RegExp(ENTRY_RE.source, ENTRY_RE.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const type = match[1].toLowerCase();
    const key = match[2].trim().toLowerCase();
    const entry: BibEntry = { type, author: "", title: "", year: "" };
    for (const [field, value] of parseBibFields(match[3])) {
      switch (field) {
        case "author":
          entry.author = value;
          break;
        case "title":
          entry.title = value;
          break;
        case "journal":
        case "journaltitle":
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
        case "date": {
          // BibLaTeX-style date (e.g. 2008-05-01): derive the year.
          if (!entry.year) {
            const m = /(\d{4})/.exec(value);
            if (m) entry.year = m[1];
          }
          break;
        }
        case "publisher":
          entry.publisher = value;
          break;
        case "edition":
          entry.edition = value;
          break;
        case "url":
          entry.url = value;
          break;
        case "doi":
          entry.doi = value;
          break;
        case "editor":
          entry.editor = value;
          break;
        case "school":
          entry.school = value;
          break;
        case "institution":
          entry.institution = value;
          break;
        case "organization":
          entry.organization = value;
          break;
        case "howpublished":
          entry.howpublished = value;
          break;
        case "note":
          entry.note = value;
          break;
        case "urldate":
          entry.urldate = value;
          break;
        case "series":
          entry.series = value;
          break;
        case "address":
          entry.address = value;
          break;
        case "month":
          entry.month = value;
          break;
      }
    }
    entries.set(key, entry);
  }
  return entries;
}

// ── Path resolution ────────────────────────────────────────────────────────

const CONTENT_ROOT = resolve(process.cwd(), "src/content");
const BLOG_ROOT = join(CONTENT_ROOT, "blog");

export function resolveBibPath(slug: string | null): string | null {
  if (slug === null) return join(BLOG_ROOT, "references.bib");
  if (!slug || slug.includes("\\")) return null;
  const parts = slug.split("/");
  // The internal share/<slug> source id points to the parallel share root;
  // public blog slugs continue to resolve beneath src/content/blog.
  if (parts.length > 2 || (parts.length === 2 && parts[0] !== "share")) return null;
  if (parts.some((p) => !p || p === "." || p === "..")) return null;
  const root = parts[0] === "share" ? CONTENT_ROOT : BLOG_ROOT;
  return join(root, ...parts, "references.bib");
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

// Anchor ids/hrefs are built from citekeys; strip anything outside a
// conservative charset so a malformed bib key can never break out of the
// attribute context. Applied on both sides (link + target) so anchors
// stay consistent.
function safeKeyId(key: string): string {
  return key.replace(/[^a-z0-9\-_:.]/g, "");
}

function getAuthorLastName(author: string): string {
  const authors = author.split(/\s+and\s+/);
  const lastNames = authors.map((a) => a.split(",")[0].trim());
  if (lastNames.length === 1) return lastNames[0];
  if (lastNames.length === 2) return `${lastNames[0]} & ${lastNames[1]}`;
  return `${lastNames[0]} et al.`;
}

function formatCitationParts(
  entry: BibEntry,
  key: string,
  fmt: "paren" | "intext" | "yearonly",
): { text: string; href: string } {
  const author = getAuthorLastName(entry.author);
  const year = entry.year || "n.d.";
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
  return { text, href: `#ref-${safeKeyId(key)}` };
}

function formatCitationHtml(
  entry: BibEntry,
  key: string,
  fmt: "paren" | "intext" | "yearonly",
): string {
  const { text, href } = formatCitationParts(entry, key, fmt);
  return `<a href="${href}" class="citation-link">${escapeHtml(text)}</a>`;
}

// ── Bibliography generation ────────────────────────────────────────────────

function safeUrl(url: string): string | null {
  return /^https?:\/\//i.test(url) ? url : null;
}

// ── Bibliography parts ─────────────────────────────────────────────────────
//
// Each reference entry is built as a flat list of parts. Two renderers share
// this single source of truth:
//   - serializeBibPart()  → HTML string (processCitations string API)
//   - bibPartToHast()     → hast nodes (rehype plugin; the MDX recma compiler
//                           cannot handle `raw` nodes, so the plugin must
//                           emit real element trees)

type BibPart =
  | { kind: "text"; value: string }
  | { kind: "i"; value: string }
  | { kind: "a"; href: string; children: BibPart[] };

function serializeBibPart(part: BibPart): string {
  switch (part.kind) {
    case "text":
      return escapeHtml(part.value);
    case "i":
      return `<i>${escapeHtml(part.value)}</i>`;
    case "a":
      return `<a href="${escapeHtml(part.href)}" target="_blank" rel="noopener" class="bib-url">${part.children.map(serializeBibPart).join("")}</a>`;
  }
}

function bibPartToHast(part: BibPart): any {
  switch (part.kind) {
    case "text":
      return { type: "text", value: part.value };
    case "i":
      return {
        type: "element",
        tagName: "i",
        properties: {},
        children: [{ type: "text", value: part.value }],
      };
    case "a":
      return {
        type: "element",
        tagName: "a",
        properties: {
          href: part.href,
          target: "_blank",
          rel: ["noopener"],
          className: ["bib-url"],
        },
        children: part.children.map(bibPartToHast),
      };
  }
}

function formatBibEntryParts(key: string, entry: BibEntry): BibPart[] {
  const parts: BibPart[] = [];
  const text = (value: string): BibPart => ({ kind: "text", value });
  const ital = (value: string): BibPart => ({ kind: "i", value });
  const firstOf = (...vals: Array<string | undefined>): string | undefined =>
    vals.find((v) => v !== undefined && v !== "");

  const authorList = entry.author ? entry.author.replace(/\s+and\s+/g, ", ") : "";
  const year = entry.year || "n.d.";
  const safeLink = entry.url ? safeUrl(entry.url) : null;

  parts.push(text(authorList ? `${authorList} (${year}). ` : `(${year}). `));
  if (safeLink) {
    parts.push({ kind: "a", href: safeLink, children: [ital(entry.title)] });
  } else {
    parts.push(ital(entry.title));
  }
  parts.push(text("."));

  switch (entry.type) {
    case "article": {
      if (entry.journal) {
        parts.push(text(" "), ital(entry.journal));
        if (entry.volume) parts.push(text(`, ${entry.volume}`));
        if (entry.number) parts.push(text(`(${entry.number})`));
        if (entry.pages) parts.push(text(`, ${entry.pages}`));
        parts.push(text("."));
      }
      break;
    }
    case "book": {
      if (entry.series) parts.push(text(" "), ital(entry.series), text("."));
      if (entry.edition) parts.push(text(` (${entry.edition} ed.)`));
      if (entry.publisher) parts.push(text(` ${entry.publisher}.`));
      break;
    }
    case "inbook":
    case "incollection": {
      if (entry.booktitle) {
        parts.push(text(" In"));
        if (entry.editor) {
          const plural = /\s+and\s+/.test(entry.editor);
          const editors = entry.editor.replace(/\s+and\s+/g, ", ");
          parts.push(text(` ${editors} (Ed${plural ? "s" : ""}.),`));
        }
        parts.push(text(" "), ital(entry.booktitle));
        if (entry.pages) parts.push(text(` (pp. ${entry.pages})`));
        parts.push(text("."));
      }
      if (entry.edition) parts.push(text(` (${entry.edition} ed.)`));
      if (entry.publisher) parts.push(text(` ${entry.publisher}.`));
      break;
    }
    case "inproceedings":
    case "conference": {
      if (entry.booktitle) {
        parts.push(text(" In "), ital(entry.booktitle));
        if (entry.pages) parts.push(text(` (pp. ${entry.pages})`));
        parts.push(text("."));
      }
      const pub = firstOf(entry.publisher, entry.organization);
      if (pub) parts.push(text(` ${pub}.`));
      break;
    }
    case "proceedings": {
      const pub = firstOf(entry.publisher, entry.organization);
      if (pub) parts.push(text(` ${pub}.`));
      break;
    }
    case "phdthesis": {
      parts.push(text(" [Doctoral dissertation]."));
      const school = firstOf(entry.school, entry.institution);
      if (school) parts.push(text(` ${school}.`));
      break;
    }
    case "mastersthesis": {
      parts.push(text(" [Master's thesis]."));
      const school = firstOf(entry.school, entry.institution);
      if (school) parts.push(text(` ${school}.`));
      break;
    }
    case "thesis": {
      parts.push(text(entry.note ? ` [${entry.note}].` : " [Thesis]."));
      const school = firstOf(entry.school, entry.institution);
      if (school) parts.push(text(` ${school}.`));
      break;
    }
    case "techreport":
    case "report": {
      if (entry.number) parts.push(text(` (Report No. ${entry.number})`));
      const inst = firstOf(entry.institution, entry.organization, entry.publisher);
      if (inst) parts.push(text(` ${inst}.`));
      break;
    }
    case "manual": {
      const org = firstOf(entry.organization, entry.publisher);
      if (org) parts.push(text(` ${org}.`));
      if (entry.edition) parts.push(text(` ${entry.edition} ed.`));
      break;
    }
    case "booklet": {
      const how = firstOf(entry.howpublished, entry.publisher);
      if (how) parts.push(text(` ${how}.`));
      break;
    }
    case "unpublished": {
      parts.push(text(" [Unpublished manuscript]."));
      if (entry.note) parts.push(text(` ${entry.note}.`));
      break;
    }
    case "patent": {
      if (entry.number) parts.push(text(` Patent No. ${entry.number}.`));
      break;
    }
    case "online":
    case "webpage":
    case "www": {
      // Web page / blog post: site name from organization, publisher or
      // howpublished; optional access date from urldate.
      const site = firstOf(entry.organization, entry.publisher, entry.howpublished);
      if (site) parts.push(text(" "), ital(site), text("."));
      if (entry.urldate) parts.push(text(` Retrieved ${entry.urldate}.`));
      break;
    }
    default: {
      // @misc and unknown types: heuristic fallback (journal → article-like,
      // booktitle → proceedings-like, publisher → book-like).
      if (entry.journal) {
        parts.push(text(" "), ital(entry.journal));
        if (entry.volume) parts.push(text(`, ${entry.volume}`));
        if (entry.number) parts.push(text(`(${entry.number})`));
        if (entry.pages) parts.push(text(`, ${entry.pages}`));
        parts.push(text("."));
      } else if (entry.booktitle) {
        parts.push(text(" In "), ital(entry.booktitle));
        if (entry.pages) parts.push(text(` (pp. ${entry.pages})`));
        parts.push(text("."));
      } else if (entry.publisher) {
        if (entry.edition) parts.push(text(` (${entry.edition} ed.)`));
        parts.push(text(` ${entry.publisher}.`));
      } else if (entry.howpublished) {
        parts.push(text(` ${entry.howpublished}.`));
      } else if (entry.note) {
        parts.push(text(` ${entry.note}.`));
      }
      break;
    }
  }

  if (entry.doi) {
    const doi = entry.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim();
    if (doi) {
      const doiUrl = safeUrl(`https://doi.org/${doi}`);
      if (doiUrl) {
        parts.push(
          text(" "),
          { kind: "a", href: doiUrl, children: [text(doiUrl)] },
          text("."),
        );
      }
    }
  }

  return parts;
}

function formatBibEntry(
  num: number,
  key: string,
  entry: BibEntry,
): string {
  const body = formatBibEntryParts(key, entry).map(serializeBibPart).join("");
  return `<div class="csl-entry" id="ref-${safeKeyId(key)}">[${num}] ${body}</div>`;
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

// hast counterparts for the rehype plugin (MDX-safe, no `raw` nodes).

function buildBibliographyNode(
  cited: Map<string, number>,
  entries: Map<string, BibEntry>,
): any | null {
  const sorted = [...cited.entries()].sort((a, b) => a[1] - b[1]);
  const children: any[] = [];
  for (const [key, num] of sorted) {
    const entry = entries.get(key);
    if (!entry) continue;
    children.push({
      type: "element",
      tagName: "div",
      properties: { className: ["csl-entry"], id: `ref-${safeKeyId(key)}` },
      children: [
        { type: "text", value: `[${num}] ` },
        ...formatBibEntryParts(key, entry).map(bibPartToHast),
      ],
    });
  }
  if (children.length === 0) return null;
  return {
    type: "element",
    tagName: "div",
    properties: { id: "refs", className: ["references", "csl-bib-body"] },
    children,
  };
}

function buildHighlightScriptNode(): any {
  return {
    type: "element",
    tagName: "script",
    properties: {},
    children: [{ type: "text", value: HIGHLIGHT_SCRIPT_BODY }],
  };
}

// ── Highlight animation script ─────────────────────────────────────────────

const HIGHLIGHT_SCRIPT_BODY = `(function(){function h(){var e=window.location.hash;if(!e||!e.match(/^#ref-/))return;var t=document.querySelector(e);if(!t)return;t.classList.add("citation-highlight");setTimeout(function(){t.classList.remove("citation-highlight")},2000)}window.addEventListener("DOMContentLoaded",function(){setTimeout(h,100)});window.addEventListener("hashchange",h);document.addEventListener("click",function(e){var t=e.target.closest("a.citation-link");if(!t)return;setTimeout(h,100)})})();`;

const HIGHLIGHT_SCRIPT = `
<script>
${HIGHLIGHT_SCRIPT_BODY}
</script>`;

// ── Citation regex ─────────────────────────────────────────────────────────
//
// `\nocite{k1, k2}` lists entries in the bibliography without an in-text
// citation (BibTeX idiom); the directive itself never renders. Citation
// matches keep their original group layout, shifted by one:
//   group 1 = nocite payload, group 2 = "-", group 3 = bracketed keys,
//   group 4 = in-text key.

const CITATION_RE =
  /\[(-?)@([^\]]+)\]|(?<=^|\s)@(\w[\w-]*)/g;

const TOKEN_RE_SOURCE = `\\\\nocite\\{([^}]*)\\}|${CITATION_RE.source}`;

function makeTokenRe(): RegExp {
  return new RegExp(TOKEN_RE_SOURCE, "g");
}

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

const ESCAPED_AT_SENTINEL = String.fromCharCode(0xE000);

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
  const dash = match[2]; // "-" for [-@key]
  const bracketedKeys = match[3]; // "k1; @k2" for [@key] or [-@key]
  const intextKey = match[4]; // "k1" for @key (inline)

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

// `\nocite{...}` payload: comma- or semicolon-separated citekeys.
function extractNociteKeys(raw: string): string[] {
  return raw
    .split(/[;,]/)
    .map((k) => k.trim().replace(/^@/, "").toLowerCase())
    .filter((k) => k.length > 0);
}

// Normalize a frontmatter nocite entry to a citekey.
function normalizeNociteKey(raw: unknown): string {
  return typeof raw === "string"
    ? raw.trim().replace(/^@/, "").toLowerCase()
    : "";
}

// ── Markdown string processor ──────────────────────────────────────────────

export function processCitations(
  markdown: string,
  options?: { postSlug?: string; nocite?: string[] },
): string {
  const entries = options?.postSlug
    ? loadCascadedEntries(options.postSlug)
    : loadCascadedEntries();
  const cited = new Map<string, number>();
  let nextNum = 1;

  const processed = markdown.replace(
    makeTokenRe(),
    (
      full: string,
      nociteRaw: string,
      dash: string,
      keys: string,
      intextKey: string,
    ) => {
      if (nociteRaw !== undefined) {
        // \nocite{k1, k2}: bibliography-only, directive is not rendered.
        for (const k of extractNociteKeys(nociteRaw)) {
          if (entries.has(k) && !cited.has(k)) cited.set(k, nextNum++);
        }
        return "";
      }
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
              const author = escapeHtml(getAuthorLastName(entry.author));
              const year = escapeHtml(entry.year || "n.d.");
              parts.push(`<a href="#ref-${safeKeyId(k)}" class="citation-link">${author}, ${year}</a>`);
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

  // Explicit nocite option: appended after all document-order citations.
  for (const rawKey of options?.nocite ?? []) {
    const k = normalizeNociteKey(rawKey);
    if (k && entries.has(k) && !cited.has(k)) cited.set(k, nextNum++);
  }

  if (cited.size > 0) {
    return processed + "\n\n" + generateBibliography(cited, entries);
  }
  return processed;
}

// ── Slug extraction ───────────────────────────────────────────────────────

function extractSlug(filePath: string): string | null {
  const match = /src\/content\/(blog|share)\//.exec(filePath);
  if (!match || match.index === undefined) return null;
  const relativePath = filePath.slice(match.index + match[0].length);
  const slug = relativePath.replace(/\.\w+$/, "");
  return match[1] === "share" ? `share/${slug}` : slug;
}

// ── Rehype plugin ──────────────────────────────────────────────────────────

export function rehypeCitationPlugin(): (tree: any, vfile: any) => void {
  return (tree: any, vfile: any) => {
    const slug = /src\/content\/(?:blog|share)\//.test(String(vfile?.path ?? ""))
      ? extractSlug(vfile.path)
      : null;
    const entries = loadCascadedEntries(slug);

    let nextNum = 1;
    const numberAssignments = new Map<string, number>();
    let sawNociteDirective = false;

    // ── First pass: collect keys and assign numbers ─────────────────────────

    function collect(node: any) {
      if (isSkippedElement(node)) return;
      if (node.type === "text") {
        const regex = makeTokenRe();
        let m: RegExpExecArray | null;
        while ((m = regex.exec(node.value)) !== null) {
          if (m[1] !== undefined) {
            sawNociteDirective = true;
            for (const k of extractNociteKeys(m[1])) {
              if (entries.has(k) && !numberAssignments.has(k)) {
                numberAssignments.set(k, nextNum++);
              }
            }
            continue;
          }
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

    // Frontmatter `nocite: [key1, key2]` — the MDX-safe way to list
    // references without an in-text citation (in MDX, `{...}` parses as a
    // JS expression, so the inline \nocite{...} directive is .md-only).
    // Numbered after all document-order citations, in frontmatter order.
    const fmNocite: unknown = vfile?.data?.astro?.frontmatter?.nocite;
    if (Array.isArray(fmNocite)) {
      for (const rawKey of fmNocite) {
        const k = normalizeNociteKey(rawKey);
        if (k && entries.has(k) && !numberAssignments.has(k)) {
          numberAssignments.set(k, nextNum++);
        }
      }
    }

    // ── Second pass: replace text nodes with hast element nodes ────────────
    //
    // Replacements are real hast elements (never `raw` nodes): the MDX recma
    // compiler cannot handle `raw`, and plain text nodes keep the surrounding
    // content automatically escaped by the serializer in both pipelines.

    function citationLinkElement(
      entry: BibEntry,
      key: string,
      fmt: "paren" | "intext" | "yearonly",
    ): any {
      const { text, href } = formatCitationParts(entry, key, fmt);
      return {
        type: "element",
        tagName: "a",
        properties: { href, className: ["citation-link"] },
        children: [{ type: "text", value: text }],
      };
    }

    // Returns the replacement nodes for one citation match, or null when the
    // matched keys are unknown (original text is then left untouched).
    function renderCitationNodes(m: RegExpExecArray): any[] | null {
      const dash = m[2];
      const bracketedKeys = m[3];
      const intextKey = m[4];

      if (dash === "-" && bracketedKeys !== undefined) {
        const key = bracketedKeys.trim().toLowerCase();
        const entry = entries.get(key);
        return entry ? [citationLinkElement(entry, key, "yearonly")] : null;
      }
      if (bracketedKeys !== undefined) {
        const keyList = bracketedKeys
          .split(";")
          .map((k: string) => k.trim().replace(/^@/, "").toLowerCase());
        if (keyList.length === 1) {
          const entry = entries.get(keyList[0]);
          return entry
            ? [citationLinkElement(entry, keyList[0], "paren")]
            : null;
        }
        const nodes: any[] = [{ type: "text", value: "(" }];
        let linked = 0;
        for (const k of keyList) {
          const entry = entries.get(k);
          if (entry) {
            if (linked > 0) nodes.push({ type: "text", value: "; " });
            linked++;
            nodes.push(
              {
                type: "element",
                tagName: "a",
                properties: {
                  href: `#ref-${safeKeyId(k)}`,
                  className: ["citation-link"],
                },
                children: [
                  {
                    type: "text",
                    value: `${getAuthorLastName(entry.author)}, ${entry.year || "n.d."}`,
                  },
                ],
              },
            );
          }
        }
        if (linked === 0) return null;
        nodes.push({ type: "text", value: ")" });
        return nodes;
      }
      if (intextKey !== undefined) {
        const key = intextKey.trim().toLowerCase();
        const entry = entries.get(key);
        return entry ? [citationLinkElement(entry, key, "intext")] : null;
      }
      return null;
    }

    // Expand one text node into an array of nodes (plain text + link
    // elements). Returns [node] unchanged when nothing was replaced.
    function tokenizeTextNode(node: any): any[] {
      const regex = makeTokenRe();
      let m: RegExpExecArray | null;
      const out: any[] = [];
      let lastIndex = 0;
      let didChange = false;

      const pushText = (value: string) => {
        if (value.length > 0) out.push({ type: "text", value });
      };

      while ((m = regex.exec(node.value)) !== null) {
        if (m[1] !== undefined) {
          // \nocite directive — removed from the rendered output.
          didChange = true;
          pushText(node.value.slice(lastIndex, m.index));
          lastIndex = regex.lastIndex;
          continue;
        }
        const replacement = renderCitationNodes(m);
        if (replacement === null) continue;
        didChange = true;
        pushText(node.value.slice(lastIndex, m.index));
        out.push(...replacement);
        lastIndex = regex.lastIndex;
      }

      if (!didChange) return [node];
      pushText(node.value.slice(lastIndex));
      return out;
    }

    function replaceInChildren(node: any) {
      if (isSkippedElement(node)) return;
      if (!node.children) return;
      const newChildren: any[] = [];
      for (const child of node.children) {
        if (child.type === "text") {
          newChildren.push(...tokenizeTextNode(child));
        } else {
          replaceInChildren(child);
          newChildren.push(child);
        }
      }
      node.children = newChildren;
    }
    if (numberAssignments.size > 0 || sawNociteDirective) {
      replaceInChildren(tree);

      // ── Append bibliography + highlight script ───────────────────────────

      if (numberAssignments.size > 0) {
        const bibNode = buildBibliographyNode(numberAssignments, entries);
        if (bibNode) {
          tree.children.push(bibNode);
          tree.children.push(buildHighlightScriptNode());
        }
      }
    }

    // Runs even without citations: escaped "@" sentinels must not leak.
    restoreEscapedAts(tree);
  };
}
