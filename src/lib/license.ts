// ── Post license declaration ───────────────────────────────────────────────
//
// A post declares its license in frontmatter:
//
//     license: CC BY-NC-SA 4.0      # or "MIT", "Apache-2.0", "CC0 1.0", ...
//
// The rehype plugin below renders one small-print line at the bottom of the
// post body — above the references section when one exists — naming the
// license and linking to its full text. Chinese posts (lang: zh, the
// default) get the Chinese statement, English posts the English one.
//
// `resolveLicense` recognizes the whole Creative Commons suite (any element
// combination, 4.0/3.0/... versions) and CC0, plus the mainstream software
// licenses (MIT, Apache, GPL/LGPL/AGPL, BSD, MPL, EPL, ISC, Unlicense) under
// their SPDX ids and common aliases. Unknown strings still render as a
// plain-text declaration (no link) and log a build-time warning.

export interface LicenseInfo {
  /** English display name, e.g. "Creative Commons Attribution 4.0 International License". */
  nameEn: string;
  /** Chinese display name, e.g. "知识共享署名 4.0 国际许可协议". */
  nameZh: string;
  /** Link to the full license text (English / canonical). */
  url: string;
  /** Optional Chinese-language version of the full text. */
  urlZh?: string;
  /**
   * Badge icons shown before the statement, as CC's own sites do it: the
   * official press-kit SVGs (cached locally under public/assets/cc), one for
   * the CC mark itself plus one per license element. Absent for non-CC
   * licenses, which have no official badges.
   */
  icons?: string[];
}

const CC_ICON_BASE = "/assets/cc";
const ccIcons = (...names: string[]) => names.map((n) => `${CC_ICON_BASE}/${n}.svg`);

// ── Creative Commons ───────────────────────────────────────────────────────

const CC_ELEMENTS: Record<string, { en: string; zh: string }> = {
  by: { en: "Attribution", zh: "署名" },
  nc: { en: "NonCommercial", zh: "非商业性使用" },
  nd: { en: "NoDerivatives", zh: "禁止演绎" },
  sa: { en: "ShareAlike", zh: "相同方式共享" },
};
// Canonical element order, matching how CC writes the names (BY-NC-SA, ...).
const CC_ORDER = ["by", "nc", "nd", "sa"];

function ccVersionSuffixEn(version: string): string {
  if (version.startsWith("4.")) return "International";
  if (version.startsWith("3.")) return "Unported";
  return "";
}

function ccVersionSuffixZh(version: string): string {
  if (version.startsWith("4.")) return "国际";
  if (version.startsWith("3.")) return "未本地化";
  return "";
}

function resolveCreativeCommons(normalized: string): LicenseInfo | null {
  // CC0 1.0 public-domain dedication.
  if (/^cc-?0(?:-?1\.0)?$/.test(normalized)) {
    return {
      nameEn: "CC0 1.0 Universal Public Domain Dedication",
      nameZh: "CC0 1.0 通用公共领域贡献宣告",
      url: "https://creativecommons.org/publicdomain/zero/1.0/",
      icons: ccIcons("cc", "zero"),
    };
  }

  const m = normalized.match(/^cc-(.+)$/);
  if (!m) return null;
  const tokens = m[1].split("-").filter(Boolean);
  let version = "4.0";
  if (tokens.length > 0 && /^\d+\.\d+$/.test(tokens[tokens.length - 1])) {
    version = tokens.pop() as string;
  }
  // A valid CC license carries "by" plus any of nc/nd/sa, in canonical order.
  if (tokens[0] !== "by") return null;
  const sorted = [...tokens].sort(
    (a, b) => CC_ORDER.indexOf(a) - CC_ORDER.indexOf(b),
  );
  if (
    tokens.some((t) => !(t in CC_ELEMENTS)) ||
    new Set(tokens).size !== tokens.length ||
    sorted.join(",") !== tokens.join(",")
  ) {
    return null;
  }

  const slug = tokens.join("-");
  const en = tokens.map((t) => CC_ELEMENTS[t].en).join("-");
  const zh = tokens.map((t) => CC_ELEMENTS[t].zh).join("-");
  const suffixEn = ccVersionSuffixEn(version);
  const suffixZh = ccVersionSuffixZh(version);
  return {
    nameEn: `Creative Commons ${en} ${version}${suffixEn ? ` ${suffixEn}` : ""} License`,
    nameZh: `知识共享${zh} ${version}${suffixZh ? ` ${suffixZh}` : ""}许可协议`,
    url: `https://creativecommons.org/licenses/${slug}/${version}/`,
    urlZh: `https://creativecommons.org/licenses/${slug}/${version}/deed.zh-hans`,
    icons: ccIcons("cc", ...tokens),
  };
}

// ── Mainstream software licenses ───────────────────────────────────────────

const KNOWN_LICENSES: Record<string, LicenseInfo> = {
  mit: {
    nameEn: "MIT License",
    nameZh: "MIT 许可证",
    url: "https://opensource.org/licenses/MIT",
  },
  isc: {
    nameEn: "ISC License",
    nameZh: "ISC 许可证",
    url: "https://opensource.org/licenses/ISC",
  },
  "apache-2.0": {
    nameEn: "Apache License 2.0",
    nameZh: "Apache 许可证 2.0",
    url: "https://www.apache.org/licenses/LICENSE-2.0",
  },
  "gpl-2.0": {
    nameEn: "GNU General Public License v2.0",
    nameZh: "GNU 通用公共许可证 2.0",
    url: "https://www.gnu.org/licenses/old-licenses/gpl-2.0.html",
  },
  "gpl-3.0": {
    nameEn: "GNU General Public License v3.0",
    nameZh: "GNU 通用公共许可证 3.0",
    url: "https://www.gnu.org/licenses/gpl-3.0.html",
  },
  "lgpl-2.1": {
    nameEn: "GNU Lesser General Public License v2.1",
    nameZh: "GNU 宽通用公共许可证 2.1",
    url: "https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html",
  },
  "lgpl-3.0": {
    nameEn: "GNU Lesser General Public License v3.0",
    nameZh: "GNU 宽通用公共许可证 3.0",
    url: "https://www.gnu.org/licenses/lgpl-3.0.html",
  },
  "agpl-3.0": {
    nameEn: "GNU Affero General Public License v3.0",
    nameZh: "GNU Affero 通用公共许可证 3.0",
    url: "https://www.gnu.org/licenses/agpl-3.0.html",
  },
  "bsd-2-clause": {
    nameEn: 'BSD 2-Clause "Simplified" License',
    nameZh: "BSD 二条款许可证",
    url: "https://opensource.org/licenses/BSD-2-Clause",
  },
  "bsd-3-clause": {
    nameEn: 'BSD 3-Clause "New" or "Revised" License',
    nameZh: "BSD 三条款许可证",
    url: "https://opensource.org/licenses/BSD-3-Clause",
  },
  "mpl-2.0": {
    nameEn: "Mozilla Public License 2.0",
    nameZh: "Mozilla 公共许可证 2.0",
    url: "https://www.mozilla.org/en-US/MPL/2.0/",
  },
  "epl-2.0": {
    nameEn: "Eclipse Public License 2.0",
    nameZh: "Eclipse 公共许可证 2.0",
    url: "https://www.eclipse.org/legal/epl-2.0/",
  },
  unlicense: {
    nameEn: "Unlicense",
    nameZh: "Unlicense 公有领域贡献",
    url: "https://unlicense.org/",
  },
};

const LICENSE_ALIASES: Record<string, string> = {
  mit: "mit",
  "mit-license": "mit",
  isc: "isc",
  "isc-license": "isc",
  apache: "apache-2.0",
  "apache-2": "apache-2.0",
  "apache2": "apache-2.0",
  "apache-license-2.0": "apache-2.0",
  gpl: "gpl-3.0",
  gpl2: "gpl-2.0",
  "gpl-2": "gpl-2.0",
  gplv2: "gpl-2.0",
  "gpl-v2": "gpl-2.0",
  gpl3: "gpl-3.0",
  "gpl-3": "gpl-3.0",
  gplv3: "gpl-3.0",
  "gpl-v3": "gpl-3.0",
  lgpl: "lgpl-3.0",
  lgplv3: "lgpl-3.0",
  agpl: "agpl-3.0",
  agplv3: "agpl-3.0",
  bsd: "bsd-3-clause",
  "bsd-2": "bsd-2-clause",
  "bsd-3": "bsd-3-clause",
  "simplified-bsd": "bsd-2-clause",
  mpl: "mpl-2.0",
  "mpl-2": "mpl-2.0",
  epl: "epl-2.0",
  "epl-2": "epl-2.0",
  unlicense: "unlicense",
  "the-unlicense": "unlicense",
};

/** Normalize a frontmatter string for lookup: lowercase, spaces/underscores → hyphens. */
function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Map a frontmatter license string to display names + canonical URL.
 * Returns null for unrecognized licenses.
 */
export function resolveLicense(raw: string): LicenseInfo | null {
  const key = normalizeKey(raw);
  if (!key) return null;
  const cc = resolveCreativeCommons(key);
  if (cc) return cc;
  const canonical = LICENSE_ALIASES[key] ?? key;
  return KNOWN_LICENSES[canonical] ?? null;
}

// ── Statement construction ─────────────────────────────────────────────────

export interface LicenseStatement {
  before: string;
  name: string;
  url: string | null;
  after: string;
}

export function buildStatement(raw: string, lang: "zh" | "en"): LicenseStatement {
  const info = resolveLicense(raw);
  if (!info) {
    console.warn(`[license] unrecognized license "${raw}" — rendering without a link`);
    return lang === "zh"
      ? { before: "本文采用 ", name: raw, url: null, after: " 进行许可。" }
      : { before: "This work is licensed under ", name: raw, url: null, after: "." };
  }
  if (lang === "zh") {
    // Pad Latin-named licenses with spaces so CJK and Latin don't touch.
    const name = info.nameZh;
    const padStart = /^[\x21-\x7e]/.test(name) ? " " : "";
    const padEnd = /[\x21-\x7e]$/.test(name) ? " " : "";
    return {
      before: `本文采用${padStart}`,
      name,
      url: info.urlZh ?? info.url,
      after: `${padEnd}进行许可。`,
    };
  }
  return {
    before: "This work is licensed under the ",
    name: info.nameEn,
    url: info.url,
    after: ".",
  };
}

// ── Rehype plugin ──────────────────────────────────────────────────────────
//
// Reads `license` from the post's frontmatter (Astro exposes it on the vfile)
// and appends the declaration line to the content root — inserted before the
// #refs bibliography when the citation plugin produced one. The footnote pass
// subsequently keeps the footnote section ahead of this declaration.
//
// The line carries BOTH language variants (`.license-zh` / `.license-en`);
// CSS hides the one not matching the site's `data-lang`, so the declaration
// follows the language toggle without a reload. CC licenses also get their
// official element badges (press-kit SVGs cached in public/assets/cc),
// wrapped in a link to the license — the same presentation CC itself uses.

function buildVariant(raw: string, lang: "zh" | "en"): any {
  const statement = buildStatement(raw, lang);
  const children: any[] = [{ type: "text", value: statement.before }];
  if (statement.url) {
    children.push({
      type: "element",
      tagName: "a",
      properties: { href: statement.url },
      children: [{ type: "text", value: statement.name }],
    });
  } else {
    children.push({ type: "text", value: statement.name });
  }
  children.push({ type: "text", value: statement.after });
  return {
    type: "element",
    tagName: "span",
    properties: { className: [`license-${lang}`] },
    children,
  };
}

export function rehypeLicense() {
  return (tree: any, file: any) => {
    const frontmatter = file?.data?.astro?.frontmatter ?? {};
    const raw = typeof frontmatter.license === "string" ? frontmatter.license.trim() : "";
    if (!raw) return;

    const info = resolveLicense(raw);
    const children: any[] = [];

    if (info?.icons) {
      children.push(
        {
          type: "element",
          tagName: "a",
          properties: {
            href: info.url,
            className: ["license-icons"],
            ariaLabel: info.nameEn,
          },
          children: info.icons.map((src) => ({
            type: "element",
            tagName: "img",
            properties: { src, alt: "", height: 16, width: 16 },
          })),
        },
        { type: "text", value: " " },
      );
    }

    children.push(buildVariant(raw, "zh"), buildVariant(raw, "en"));

    const node = {
      type: "element",
      tagName: "p",
      properties: { className: ["post-license"] },
      children,
    };

    const siblings: any[] = tree.children ?? [];
    const refsIndex = siblings.findIndex(
      (n) => n.type === "element" && n.properties?.id === "refs",
    );
    if (refsIndex >= 0) siblings.splice(refsIndex, 0, node);
    else siblings.push(node);
  };
}
