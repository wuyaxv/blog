# Architecture: wuyaxv Personal Blog

## 1. Project Overview

wuyaxv is a personal blog built with Astro 7, deployed on Vercel with Docker support. It serves MDX content, tracks visitor analytics in a Turso (libsql) database, and provides an admin dashboard with ECharts visualizations.

**Domain:** [https://wuyaxv.dev](https://wuyaxv.dev)

### Core Capabilities

| Capability | Implementation |
|---|---|
| Blog | MDX (Markdown + KaTeX + Shiki + GFM footnotes), Content Layer API |
| Sharing | Directory-driven unlisted posts in `src/content/share/`, optional standalone navigation isolation, referenced-file allowlist |
| Notebook reader | Build-time notebookjs rendering for linked `.ipynb` assets; sanitized static HTML, no notebook execution |
| Visit tracking | Self-hosted PV/UV tracking, opt-in via `tracking.enabled` in config |
| Admin dashboard | ECharts 6: timeline, geo distribution, page ranking, realtime feed |
| Internationalization | Chinese/English UI toggle, cookie-persisted, `data-i18n` attribute-driven |
| Dark theme | CSS custom properties, `prefers-color-scheme` with localStorage override |
| SEO | Sitemap, RSS, Open Graph, JSON-LD structured data |
| Configuration | Single `config.yaml`, typed YAML loader, all components import from `src/config.ts` |
| Contacts | YAML-configured list, Font Awesome 7 (self-hosted) + custom SVG |
| Asset caching | `scripts/cache-assets.js` copies FA from npm to `public/assets/fa/` at build |

---

## 2. Tech Stack

| Category | Technology | Purpose |
|---|---|---|
| Framework | Astro 7 | Static generation + SSR (hybrid) |
| Content | MDX (`@astrojs/mdx`) | Blog authoring with embedded components |
| Database | Turso (`@libsql/client`) | Edge SQLite for visit analytics |
| Charts | ECharts 6 | Client-side rendering in admin dashboard |
| Math | KaTeX (`remark-math` + `rehype-katex`) | LaTeX rendering in MDX |
| Syntax highlighting | Shiki (css-variables theme) | Code block highlighting via CSS variables |
| Icons | Font Awesome 7 (`@fortawesome/fontawesome-free`) | Self-hosted icons |
| RSS | `@astrojs/rss` | RSS feed generation |
| Sitemap | `@astrojs/sitemap` | Automatic sitemap.xml |
| Deployment | Vercel, Docker | Git-integrated auto-deploy + containerized |
| Config | `yaml` | YAML parsing for root configuration |
| Testing | Vitest | Unit tests (citation parsing) |
| Fonts | Nunito Sans + Noto Sans SC + Source Code Pro | Google Fonts CDN |

### Key Design Decisions

**Pure CSS, no framework.** Styles in a single `global.css` with CSS custom properties for theming. Zero framework lock-in, minimal build artifacts.

**Hybrid rendering.** Public pages are static-generated (`output: "static"`). Admin pages and API routes opt into SSR with `export const prerender = false`. This gives optimal cache behavior for content while enabling dynamic analytics.

**Client-side visit tracking.** `VisitTracker.astro` sends `POST /api/visit` once per session (deduped via `sessionStorage`). Decouples tracking from page rendering — zero build-time overhead.

**KaTeX from CDN.** The KaTeX CSS is loaded from jsdelivr CDN, avoiding a ~1MB dependency in the bundle.

**Font Awesome self-hosted.** FA is installed via npm and cached to `public/assets/fa/` at build via `scripts/cache-assets.js`. No CDN dependency for icons.

**GFM footnotes without client JavaScript.** Astro's GFM parser creates numbered superscript references, an ordered list and bidirectional anchors. `rehypeFootnotes` adds styling hooks, changes the accessibility-only label to a non-TOC element, and places the section before the license and bibliography.

**Static Notebook rendering.** Linked `.ipynb` attachments are parsed by notebookjs at build time. DOMPurify sanitizes markup and JavaScript outputs are removed. `/share/notebook/[...path]` is always prerendered, including SSR builds, so JSDOM never becomes a runtime dependency.

**No JS framework on public pages.** The blog uses only vanilla inline scripts for toggles. ECharts loads only on the admin dashboard.

**Config-driven architecture.** All site metadata lives in `config.yaml`. `src/config.ts` parses it with TypeScript interfaces. Every component imports its config, eliminating scattered hardcoded values.

**Shiki css-variables theme.** Syntax highlighting uses CSS custom properties (`--astro-code-foreground`, `--astro-code-token-*`), enabling full color control in `global.css` without inline styles.

---

## 3. Security Architecture

### 3.1 Authentication

Admin authentication uses a stateless Bearer token scheme with client-side SHA-256 hashing. No plaintext passwords cross the network.

**Flow:**

1. User enters password on `/admin/login`
2. Client-side JS hashes the password with SHA-256 via the Web Crypto API
3. The 64-character hex hash is stored in `sessionStorage` as `"token"`
4. Browser redirects to `/admin/stats`
5. `Admin.astro` layout guard checks `sessionStorage` for a token; missing token → redirect to `/admin/login`
6. ECharts components send `Authorization: Bearer <hash>` with every `/api/stats/*` request
7. `verifyRequest()` in `src/lib/auth.ts` extracts client IP, applies rate limiting, then compares the Bearer token against a pre-computed `SHA-256(ADMIN_PASSWORD)`

**Brute force protection:** `checkRateLimit` enforces 10 auth attempts per IP per 60 seconds. Exceeded → 401.

**Implementation detail:** The server pre-computes `SHA-256(ADMIN_PASSWORD)` at module load. Token comparison uses length check before string comparison. Since both sides produce fixed-length hex strings, timing side-channel surface is negligible.

**Design choices:**
- No server-side token generation — `SHA-256(password)` is independently computable by both sides, keeping the protocol stateless
- No JWT — no serialization, expiry, or signature verification overhead
- `sessionStorage` — persists across page reloads but clears on tab close; no cookie or localStorage

### 3.2 Environment Variable Isolation

Only variables with the `PUBLIC_` prefix are exposed to client bundles. `astro.config.ts` enforces this:

```ts
vite: { envPrefix: ["PUBLIC_"] }
```

| Variable | Scope | Purpose |
|---|---|---|
| `TURSO_DB_URL` | Server | Turso database connection URL |
| `TURSO_AUTH_TOKEN` | Server | Turso authentication token |
| `ADMIN_PASSWORD` | Server | Admin password (hashed at startup) |
| `ENCRYPTION_KEY` | Server | Salt for IP hashing and visit deduplication |

### 3.3 Content Security Policy

A strict CSP is delivered via `<meta http-equiv="Content-Security-Policy">` in `Base.astro`:

| Directive | Value | Purpose |
|---|---|---|
| `default-src` | `'self'` | All resources default to same-origin |
| `script-src` | `'self' 'unsafe-inline' 'unsafe-eval' https://registry.npmmirror.com` | Theme/i18n flash prevention, ECharts, KaTeX |
| `style-src` | `'self' 'unsafe-inline' https://registry.npmmirror.com https://fonts.loli.net` | Web fonts, KaTeX CSS |
| `font-src` | `'self' https://registry.npmmirror.com https://gstatic.loli.net` | KaTeX fonts, web fonts |
| `img-src` | `'self' data: https:` | Allows remote images in blog content |
| `connect-src` | `'self'` | API calls restricted to same origin |
| `frame-ancestors` | `'none'` | Prevents clickjacking |
| `base-uri` | `'self'` | Prevents base tag injection |
| `form-action` | `'self'` | Prevents form action hijacking |

External JavaScript (KaTeX core + auto-render, loaded from `registry.npmmirror.com`) additionally carries **Subresource Integrity (SRI)** hashes, so a compromised or mutated CDN response is rejected by the browser before execution.

### 3.4 Security Headers

HTTP security headers are configured in `vercel.json`:

| Header | Value | Purpose |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Enforce HTTPS (2 years) |
| `X-Frame-Options` | `DENY` | Defense in depth alongside `frame-ancestors` |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit referrer leakage |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Disable sensitive browser features |

`X-Content-Type-Options` and `Referrer-Policy` are also echoed as `<meta>` tags in `Base.astro` for environments where `vercel.json` doesn't apply (local dev).

### 3.5 Input Protection

**Content Collection validation:** All blog posts pass through Zod schemas in `src/content.config.ts`. Every frontmatter field is typed and constrained. Invalid frontmatter → build failure.

**Citation plugin:** `src/lib/citation.ts` escapes all BibTeX field values via `escapeHtml()` (ampersand, angle brackets, double quotes → entities), including every URL written into an `href`. External URLs pass through `safeUrl()`, which returns `null` for non-HTTP/HTTPS protocols. Citekeys embedded in anchor `id`/`href` attributes are additionally run through `safeKeyId()`, which strips any character outside `[a-z0-9\-_:.]`, so a malformed bib key can never break out of the attribute context.

**Visit tracking:** `/api/visit` validates request body fields and truncates User-Agent to 512 characters. IP addresses are SHA-256 hashed with `ENCRYPTION_KEY` as salt before storage. Geo-location is extracted server-side from Vercel edge headers, never from client data.

### 3.6 Rate Limiting

A shared in-memory rate limiter (`src/lib/ratelimit.ts`) protects both auth and API:

| Endpoint | Key | Limit | Window | Response |
|---|---|---|---|---|
| `/api/stats/*` (auth gate) | `auth:<ip>` | 10 | 60s | 401 |
| `/api/visit` | `visit:<ip>` | 60 | 60s | 429 |
| Visit deduplication | `<ip+path>` hash | 1 | 600s | 200 (silent drop) |

The rate limiter is a sliding-window Map with a 5-minute cleanup interval. Per-instance (not shared across Vercel replicas), so it provides coarse protection suitable for a personal blog — not guaranteed global throttling. The deduplication window prevents double-counting from browser pre-fetches, SPA navigations, or aggressive bots.

### 3.7 API Auth Gates

All `/api/stats/*` endpoints are protected by `verifyRequest()`:

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/stats/summary` | Yes | Changed from public to authed |
| `GET /api/stats/timeline` | Yes | Query: `?days=N` |
| `GET /api/stats/geo` | Yes | Geo distribution |
| `GET /api/stats/pages` | Yes | Page ranking |
| `GET /api/stats/realtime` | Yes | Recent visit log |
| `POST /api/visit` | No | Public, rate limited |

Guard pattern used by every protected endpoint:

```ts
if (!verifyRequest(request)) {
  return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
}
```

### 3.8 Supply Chain Security

**Dependency auditing:** CI runs `npm audit --audit-level=critical` on every push. Builds fail on critical advisories. Non-critical advisories are suppressed to keep CI green during major version transitions.

**CDN integrity:** KaTeX JS bundles include `integrity` attributes with SHA-384 hashes. Compromised CDN → browser refuses execution.

**Self-hosted icons:** Font Awesome is installed via npm and cached locally at build, eliminating that CDN attack surface.

---

## 4. Directory Structure

```
site/
├── config.yaml                        # Root configuration
├── astro.config.ts                    # Astro config (integrations, adapter, Shiki, env prefix)
├── vercel.json                        # HTTP security headers
├── package.json                       # Dependencies and scripts
├── tsconfig.json                      # TypeScript config
├── Dockerfile                         # Static: node:22-alpine → caddy:2-alpine
├── Dockerfile.ssr                     # SSR: node:22-alpine
├── docker-compose.yml                 # Docker Compose (static + SSR profiles)
├── .env.example                       # Environment variable template
├── .gitignore                         # Ignores node_modules, dist, .env, public/assets/fa/
├── scripts/
│   └── cache-assets.js                # Copies FA CSS + webfonts to public/assets/fa/
├── .github/
│   └── workflows/
│       └── ci.yml                     # CI: type check, build, test, audit
├── db/
│   └── migrations/
│       └── 001_create_visits.sql      # Turso visits table schema
├── public/
│   ├── favicon.svg                    # Site favicon
│   └── icons/                         # Custom SVG icons
├── docs/                              # Documentation
├── src/
│   ├── config.ts                      # YAML config loader with TypeScript interfaces
│   ├── content.config.ts              # Content Collection schema (Zod, Content Layer API)
│   ├── env.d.ts                       # TypeScript env declarations
│   ├── content/
│   │   ├── blog/                      # Public MDX posts (blog Content Collection)
│   │   └── share/                     # Parallel share collection: unlisted posts + asset directories
│   ├── components/                    # Astro components
│   │   ├── Nav.astro                  # Navigation links — i18n-aware
│   │   ├── Menu.astro                 # Mobile menu toggle
│   │   ├── Footer.astro               # Copyright from config
│   │   ├── ContactList.astro          # Contact links: icon mode (FA/SVG) or text mode
│   │   ├── ThemeToggle.astro          # Dark/light toggle (localStorage)
│   │   ├── LangToggle.astro           # Chinese/English toggle with inline i18n script
│   │   ├── Toggles.astro              # Theme + language; stays visible on mobile standalone share pages
│   │   ├── PostList.astro             # Blog post list (iterates PostCard)
│   │   ├── PostCard.astro             # Post card; title honours optional frontmatter redirect
│   │   ├── PostLangSwitch.astro       # Language-switch link in post header
│   │   ├── Toc.astro                  # Table of contents sidebar (responsive: hidden ≤1280px)
│   │   ├── VisitTracker.astro         # Client-side tracking script (POST /api/visit)
│   │   ├── StatsOverview.astro        # Admin: stat cards (total/today PV/UV)
│   │   ├── StatsTimeline.astro        # Admin: ECharts line chart (PV/UV over time)
│   │   ├── StatsGeoMap.astro          # Admin: ECharts horizontal bar (top countries)
│   │   ├── StatsPageRank.astro        # Admin: ECharts horizontal bar (top pages)
│   │   └── StatsRealtime.astro        # Admin: recent visits table with refresh
│   ├── layouts/
│   │   ├── Base.astro                 # Root layout: HTML shell, SEO meta, global CSS, flash prevention
│   │   └── Admin.astro                # Admin layout: wraps Base + sessionStorage auth guard
│   ├── lib/                           # Server-side library modules
│   │   ├── db.ts                      # Turso client, lazy singleton, auto-migration
│   │   ├── visit.ts                   # Visit recording + bot detection
│   │   ├── stats.ts                   # Stats queries: summary, timeline, geo, pages, realtime
│   │   ├── auth.ts                    # Bearer token verification + rate-limited auth gate
│   │   ├── ratelimit.ts               # Shared in-memory rate limiter
│   │   ├── geoip.ts                   # Extracts geo data from Vercel edge headers
│   │   ├── i18n.ts                    # Translation dictionary + language detection
│   │   ├── bio.ts                     # About page bio rendering with Markdown links
│   │   ├── citation.ts               # BibTeX parsing and reference formatting
│   │   ├── citation.test.ts          # Citation module unit tests
│   │   ├── footnote.ts                # Footnote styling hooks, TOC-safe label, backmatter ordering
│   │   ├── notebook.ts                # notebookjs rendering + JavaScript-output removal
│   │   ├── post-image.ts             # Post-local image resolution + -dark theme variants
│   │   ├── post-image.test.ts        # Post image plugin unit tests
│   │   ├── post-location.ts           # Post/share URLs, homepage redirect links, standalone predicate
│   │   ├── post-lang.ts               # Bilingual pairing across blog/share with collection-qualified keys
│   │   ├── share.ts                   # Cross-post links + referenced-attachment allowlist for both content roots
│   │   └── utils.ts                   # Date formatting, slugify
│   ├── pages/                         # File-based routing
│   │   ├── index.astro                # Home page: post list
│   │   ├── about.astro                # About page: bilingual bio + contacts
│   │   ├── 404.astro                  # Custom 404 (i18n-aware)
│   │   ├── rss.xml.ts                 # RSS feed endpoint
│   │   ├── posts/
│   │   │   └── [slug].astro           # Public post page (blog root, status != draft)
│   │   ├── share/
│   │   │   ├── [name].astro           # Unlisted post page (share/, non-draft only)
│   │   │   ├── [name].ts              # Allowlisted public attachments
│   │   │   └── notebook/[...path].astro # Prerendered Notebook reader
│   │   ├── [post]/share/[file].ts     # Allowlisted post-directory attachments
│   │   ├── admin/
│   │   │   ├── login.astro            # Admin login form
│   │   │   └── stats.astro            # Admin dashboard (ECharts)
│   │   └── api/
│   │       ├── visit.ts               # POST /api/visit
│   │       └── stats/
│   │           ├── summary.ts         # GET /api/stats/summary
│   │           ├── timeline.ts        # GET /api/stats/timeline
│   │           ├── geo.ts             # GET /api/stats/geo
│   │           ├── pages.ts           # GET /api/stats/pages
│   │           └── realtime.ts        # GET /api/stats/realtime
│   └── styles/
│       └── global.css                 # All styles: CSS variables, typography, layout, responsive
└── dist/                              # Build output (gitignored)
```

---

## 5. Configuration Architecture

### 5.1 `config.yaml` → `src/config.ts`

```
config.yaml ──(YAML parse)──→ src/config.ts ──(typed exports)──→ all components
```

`src/config.ts` defines TypeScript interfaces for every config section:

| Interface | Config Block | Consumers |
|---|---|---|
| `SiteConfig` | `site` | Base.astro, index.astro, rss.xml.ts |
| `ThemeConfig` | `theme` | Base.astro (flash-prevention script) |
| `SeoConfig` | `seo` | Base.astro |
| `FontsConfig` | `fonts` | Base.astro (CDN + local links) |
| `I18nConfig` | `i18n` | Base.astro, LangToggle.astro, i18n.ts |
| `NavConfig` | `nav` | Nav.astro |
| `AboutConfig` | `about` | about.astro, bio.ts |
| `Contact[]` | `contacts` | ContactList.astro |
| `FooterConfig` | `footer` | Footer.astro |
| `TrackingConfig` | `tracking` | db.ts (async `isTrackingEnabled()`) |
| `ShareConfig` | `share` | Vercel share-domain middleware generation |

### 5.2 Environment Variables

| Variable | Used By | Client-Exposed |
|---|---|---|
| `TURSO_DB_URL` | `lib/db.ts` | No |
| `TURSO_AUTH_TOKEN` | `lib/db.ts` | No |
| `ADMIN_PASSWORD` | `lib/auth.ts` | No |
| `ENCRYPTION_KEY` | `lib/visit.ts` (IP hashing) | No |

`astro.config.ts` restricts Vite's env exposure to only `PUBLIC_` prefixed variables. Sensitive variables never leak to client bundles.

---

## 6. Asset Caching (Font Awesome)

### 6.1 Motivation

Font Awesome is self-hosted to eliminate the CDN dependency and improve reliability.

### 6.2 Mechanism

```
npm install → @fortawesome/fontawesome-free in node_modules/
     ↓
npm run build → npm run cache-assets → scripts/cache-assets.js
     ↓                                        ↓
    copies all.min.css ──────────→ public/assets/fa/css/
    copies fa-brands-400.woff2 ──→ public/assets/fa/webfonts/
    copies fa-solid-900.woff2 ───→ public/assets/fa/webfonts/
     ↓
astro build → static files included in build output
```

The script copies only the two weights used by contact icons (`fa-brands`, `fa-solid`).

### 6.3 Integration

- `package.json`: `"cache-assets": "node scripts/cache-assets.js"` runs before `dev`, `build`, and `preview`
- `config.yaml`: `fonts.font_awesome_cdn: "/assets/fa/css/all.min.css"` — local path
- `.gitignore`: `public/assets/fa/` is gitignored, regenerated on every build

---

## 7. Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                              BROWSER                                          │
│                                                                               │
│  ┌─────────────┐  ┌──────────────────┐  ┌──────────────────────────────────┐ │
│  │ Static Pages │  │ Admin Dashboard  │  │ VisitTracker (Client JS)         │ │
│  │ (HTML+CSS)   │  │ (ECharts SPA)    │  │ POST /api/visit                  │ │
│  │              │  │ fetch() → APIs   │  │ (once per session)               │ │
│  └──────┬───────┘  └───────┬──────────┘  └──────────────┬───────────────────┘ │
│         │                  │                             │                      │
└─────────┼──────────────────┼─────────────────────────────┼──────────────────────┘
          │                  │                             │
     ┌────▼──────────────────▼─────────────────────────────▼──────────────────┐
     │                           VERCEL EDGE                                    │
     │                                                                          │
     │  ┌──────────────────────┐  ┌──────────────────────────────────────────┐ │
     │  │ Static Files (CDN)   │  │ Serverless Functions                     │ │
     │  │                      │  │                                          │ │
     │  │ • index.html         │  │  GET /api/stats/*  ──┐                  │ │
     │  │ • /posts/*           │  │  POST /api/visit    │                  │ │
     │  │ • /assets/fa/*       │  │  (SSR: prerender    │                  │ │
     │  │ • /rss.xml           │  │   = false)          │                  │ │
     │  │ • /sitemap*.xml      │  │                      │                  │ │
     │  └──────────────────────┘  └──────────────────────┼──────────────────┘ │
     │                                                    │                    │
     └────────────────────────────────────────────────────┼────────────────────┘
                                                          │
                                                    ┌─────▼──────┐
                                                    │    TURSO    │
                                                    │  (libsql)   │
                                                    │             │
                                                    │  visits     │
                                                    │  table      │
                                                    └─────────────┘
```

**Data Flow:**

1. **Blog content:** MDX files → parallel `blog` and `share` Content Collections → static HTML at build → Vercel CDN. Both collections use filename ids as public slugs; `postKey()` qualifies bilingual-map keys by collection. Blog `publish` posts use `/posts/<slug>` and feeds/listings, non-draft share posts use only `/share/<slug>`, and drafts have no page or attachment routes.
2. **Visit tracking:** Client JS → `POST /api/visit` → serverless function → `lib/visit.ts` (bot check + geo lookup + IP hash) → Turso INSERT
3. **Admin dashboard:** Login form → client-side `SHA-256(password)` → `sessionStorage` → all `/api/stats/*` calls include `Authorization: Bearer <hash>` → `lib/auth.ts` verifies → `lib/stats.ts` queries Turso → JSON → ECharts renders
4. **Configuration:** `config.yaml` → `src/config.ts` (parsed at startup) → all components import typed config

---

## 8. Component Tree (Public Pages)

```
Base.astro
├── <head>
│   ├── SEO meta (config-driven: site.title, site.description, og:*)
│   ├── <link>: Google Fonts, KaTeX CDN, Font Awesome (local /assets/fa/)
│   └── <script is:inline>: flash prevention
│       ├── data-theme = localStorage || matchMedia('prefers-color-scheme') || config.theme.default
│       └── data-lang  = cookie || config.i18n.default_lang
└── <body>
    ├── Toggles.astro (position: fixed, z-index: 100)
    │   ├── ThemeToggle.astro
    │   │   └── <script>: click → toggle data-theme + localStorage
    │   └── LangToggle.astro
    │       └── <script is:inline>:
    │           ├── Transform: {lang: {key: val}} → {key: {lang: val}}
    │           ├── applyI18n(): querySelectorAll('[data-i18n]') → textContent swap
    │           ├── click: toggle data-lang + cookie + applyI18n()
    │           └── init: button text + applyI18n()
    ├── <main>
    │   └── [page content]
    │       ├── Nav.astro (data-i18n="blog" / data-i18n="about")
    │       ├── Menu.astro (mobile hamburger toggle)
    │       ├── PostList.astro → PostCard.astro (blog home)
    │       ├── Toc.astro (data-i18n="toc", post detail page)
    │       └── ContactList.astro (about page)
    │           ├── Icon mode: <i class="fa-brands fa-github"> (self-hosted) or <img> (custom_svg)
    │           └── Text mode: <span class="contact-label" data-i18n="..."> (platform name)
    └── Footer.astro
        ├── .footer-line (divider)
        └── .footer-copy: © YEAR copyright_holder — data-i18n="allRightsReserved"
```

---

## 9. Internationalization Architecture

### 9.1 Configuration

Translations are defined in `config.yaml` under `i18n.translations`:

```yaml
i18n:
  default_lang: en
  cookie_name: lang
  cookie_max_age_seconds: 31536000  # 1 year
  translations:
    zh:
      blog: "博客"
      about: "关于"
    en:
      blog: "Blog"
      about: "About"
```

### 9.2 Runtime Flow

```
Page Load:
  1. Base.astro inline script: cookie → data-lang attribute on <html>
  2. LangToggle.astro inline script:
    a. Parse data-i18n-map from button attribute
    b. Transform {lang: {key}} → {key: {lang}} for O(1) lookups
    c. applyI18n(): forEach('[data-i18n]') → el.textContent = map[key][lang]

User Click:
  1. Toggle data-lang attribute
  2. Save lang cookie
  3. Update button text (中 ↔ EN)
  4. applyI18n() → all data-i18n elements updated
```

### 9.3 Server-Side i18n

`lib/i18n.ts` provides `t(key, lang)` for build-time translation (RSS titles, structured data).

### 9.4 Design Notes

- YAML stores translations as `{lang: {key: text}}` for readability; client-side JS transforms to `{key: {lang: text}}` for efficient per-element lookups
- `data-i18n` approach keeps public pages JS-free beyond the two toggle buttons

---

## 10. Theme Architecture

### 10.1 CSS Custom Properties

All theming uses CSS custom properties in `:root` and `[data-theme="dark"]`:

```css
:root {
  --bg: #fafaf8;
  --text: #1a1a1a;
  --accent: #7c3aed;
  /* ... */
}
[data-theme="dark"] {
  --bg: #0d0d0d;
  --text: #e0e0e0;
  /* ... */
}
```

### 10.2 Flash Prevention

Inline `<head>` script sets `data-theme` before first paint:

```javascript
var t = localStorage.getItem('theme')
  || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark'
  : h.getAttribute('data-default-theme'));
h.setAttribute('data-theme', t);
```

Priority: localStorage (user choice) > `prefers-color-scheme` > `config.theme.default`.

---

## 11. Styling Architecture

### 11.1 Single CSS File

All styles in `src/styles/global.css`. No CSS framework, no CSS-in-JS, no scoped component styles.

### 11.2 Key Systems

**Syntax Highlighting (Shiki css-variables):**
```css
:root {
  --astro-code-foreground: #383a42;
  --astro-code-background: transparent;
  --astro-code-token-constant: #986801;
  --astro-code-token-string: #50a14f;
  --astro-code-token-comment: #a0a1a7;
  --astro-code-token-keyword: #a626a4;
  --astro-code-token-function: #4078f2;
}
```

**Link hover animation:**
```css
a {
  background: linear-gradient(to right, var(--accent) 50%, var(--text) 50%);
  background-size: 200% 100%;
  background-position: 100% 0;
  background-clip: text;
  color: transparent;
  transition: background-position 0.35s ease;
}
a:hover { background-position: 0% 0; }
```

**Code blocks:**
- Font: Source Code Pro, 0.8125rem
- Background: transparent (no code block background)
- Scrollbar: 4px thin, webkit-styled
- No left border on code blocks

### 11.3 Responsive Breakpoints

| Breakpoint | Behavior |
|---|---|
| > 1280px | TOC sidebar visible |
| ≤ 1280px | TOC hidden |
| ≤ 768px | Reduced padding, repositioned toggles |

---

## 12. API Design

### 12.1 Public Endpoints

| Method | Path | Auth | Response |
|---|---|---|---|
| `POST` | `/api/visit` | None | `{ok: true}` or `{ok: true, tracking: "disabled"}` |

### 12.2 Authenticated Endpoints

All `/api/stats/*` require `Authorization: Bearer <token>`. Token is `SHA-256(ADMIN_PASSWORD)`.

| Method | Path | Query Params | Response |
|---|---|---|---|
| `GET` | `/api/stats/summary` | — | `{totalPv, totalUv, todayPv, todayUv}` |
| `GET` | `/api/stats/timeline` | `days=30` | `[{date, pv, uv}, ...]` |
| `GET` | `/api/stats/geo` | — | `[{country, pv}, ...]` |
| `GET` | `/api/stats/pages` | — | `[{path, title, pv}, ...]` |
| `GET` | `/api/stats/realtime` | `limit=20` | `[{path, ip_hash, country, time}, ...]` |

---

## 13. Visit Tracking & Bot Detection

### 13.1 Tracking Flow

```
VisitTracker.astro (client)
  ├── Checks sessionStorage._v → skip if already tracked this session
  ├── Checks config.tracking.enabled → skip if disabled
  └── POST /api/visit { path, referrer }
        │
        ▼
/api/visit (server)
  ├── Checks isTrackingEnabled() → respond disabled if false
  ├── Bot detection: 14-pattern regex on User-Agent
  ├── IP hashing: SHA-256(ENCRYPTION_KEY + ip)
  ├── Dedup: same path+hash within 10 min → silent drop
  ├── Geo lookup: x-vercel-ip-country, x-vercel-ip-city
  └── INSERT INTO visits (...)
```

### 13.2 Bot Detection Patterns

14 regex patterns covering:
- Search engines: Googlebot, Bingbot, Baiduspider, YandexBot, DuckDuckBot
- Social: Facebot, Twitterbot
- Crawlers: Slurp, PetalBot, generic patterns (`crawler`, `spider`, `scraper`)
- CLI tools: `curl`, `wget`
- Preview renderers: Iframely, Slackbot

Bots that evade detection are identifiable via the admin realtime feed.

### 13.3 IP Privacy

IP addresses are never stored in plaintext. They are SHA-256 hashed with `ENCRYPTION_KEY` as salt before storage. Geo-location is extracted from Vercel edge headers (`x-vercel-ip-country`, `x-vercel-ip-city`) via `lib/geoip.ts`.

---

## 14. Build Pipeline

```
npm run build
  ├── npm run cache-assets      # Copy FA from node_modules → public/assets/fa/
  ├── astro check               # TypeScript type checking
  └── astro build               # Astro build
       ├── Content Collections (MDX → HTML)
       ├── Static pages (index, about, 404, post pages)
       ├── RSS feed generation
       ├── Sitemap generation
       └── Serverless function bundling (@astrojs/vercel)
            └── .vercel/output/static/     # Static assets
            └── .vercel/output/functions/  # SSR endpoints
```

---

## 15. Citation Architecture

### 概述

构建时 Astro rehype 插件，将 Markdown 中的 `[@citekey]` 语法转换为 `(Author, Year)` 超链接，并在文章末尾生成编号参考文献列表。解析层基于 BibTeX 格式，支持**标准 BibTeX 全部条目类型**（`@article`、`@book`、`@booklet`、`@conference`、`@inbook`、`@incollection`、`@inproceedings`、`@manual`、`@mastersthesis`、`@misc`、`@phdthesis`、`@proceedings`、`@techreport`、`@unpublished`）以及常用 BibLaTeX 扩展类型（`@online`/`@webpage`/`@www`、`@report`、`@thesis`、`@patent`）。网页/博客等免引用资料可通过 `\nocite{...}` 指令或 frontmatter `nocite` 字段直接列入文末。

### 三级级联引用查找 (Cascading Reference Lookup)

引用数据按三级优先级级联合并，低层级先加载，高层级通过 `Map.set()` 覆盖同名键：

| 层级 | 路径 | 说明 |
|---|---|---|
| Level 1 (最高) | `src/content/{blog|share}/{post-slug}/references.bib` | 文章级引用，按文章所在 collection 解析，优先级最高 |
| Level 2 | `src/content/blog/references.bib` | 博客级引用，覆盖全局 |
| Level 3 (回退) | `src/data/references.bib` | 全局引用，加载顺序最先 |

合并逻辑在 `loadCascadedEntries(slug?)` 中实现：

1. 先加载全局 `src/data/references.bib`，写入 `Map`
2. 再加载博客级 `src/content/blog/references.bib`，同名键覆盖
3. 如果提供了 slug，加载文章级 `src/content/blog/{slug}/references.bib` 或 `src/content/share/{slug}/references.bib`，最终覆盖

### 路径安全

`resolveBibPath(slug)` 负责将 slug 转换为文件系统路径：

- 空 slug 返回博客级引用路径
- 普通文章仅接受裸 slug；分享文章仅接受内部源标识 `share/<slug>`，拒绝其他嵌套路径与 `..`
- 分别返回 `src/content/blog/<slug>/references.bib` 或 `src/content/share/<slug>/references.bib`

### 静默错误处理

`loadBibFile(path)` 封装了文件读取和解析的异常处理：

- `ENOENT` 错误 → 返回 `null`
- 解析失败 → 返回 `null`
- 空内容 → 返回空 `Map`
- 非空内容含 `@entry` 模式但解析结果为零 → 返回 `null`（标记为格式异常）

### vfile.path 集成

`rehypeCitationPlugin()` 在构建时读取 `vfile.path` 确定当前文章路径：

- 若路径包含 `src/content/blog/`，调用 `extractSlug()` 提取 slug，触发文章级级联加载
- 非博客文件（如普通页面）仅使用博客级 + 全局引用

### 双遍 Rehype 架构

插件分两遍处理 HAST 树：

1. **第一遍 (Collect)**：遍历所有 text node，用组合正则 `TOKEN_RE`（`\nocite{...}` 指令 + 引用语法）匹配，收集 cited/nocited keys 并按文档顺序分配编号；随后读取 `vfile.data.astro.frontmatter.nocite`（frontmatter 中的免引用列表，MDX 唯一可用方式），追加编号
2. **第二遍 (Replace)**：再次遍历，把含引用的 text node 展开为节点序列（纯文本节点 + `<a class="citation-link">` 元素节点）；`\nocite{...}` 指令直接删除
3. **追加**：在 HAST 树末尾插入 `<div id="refs">` 参考文献元素树 + 高亮动画 `<script>` 元素

> **MDX 兼容性（重要）**：替换产物全部是真实的 hast element/text 节点，**绝不产生 `raw` 节点**——MDX 的 recma 编译器遇到 `raw` 节点会抛出 `Cannot handle unknown node 'raw'` 导致构建失败（早期版本在此存在缺陷，含引用的 `.mdx` 文章无法构建，已通过 mock 覆盖测试发现并修复）。参考文献条目由 `formatBibEntryParts()` 生成统一的部件数组（BibPart），再分别序列化为 HTML 字符串（`processCitations` 字符串 API）或 hast 节点（rehype 插件），两条渲染路径共享同一数据源。

### 支持的引用语法

| 语法 | 示例 | 输出格式 |
|---|---|---|
| `[@key]` | `[@smith2020]` | `(Smith, 2020)` 带链接 |
| `@key` | `@smith2020` | `Smith (2020)` 带链接 |
| `[-@key]` | `[-@smith2020]` | `(2020)` 仅年份 |
| `[@k1; @k2]` | `[@smith2020; doe2019]` | `(Smith, 2020; Doe, 2019)` |
| `\nocite{k1, k2}` | `\nocite{web1, web2}` | 不渲染；条目列入文末（仅 `.md`） |
| frontmatter | `nocite: [web1]` | 条目列入文末（`.md`/`.mdx` 通用） |

### BibTeX 解析

`parseBibtex(content)` 的条目切分基于正则（`ENTRY_RE`），字段解析则由 `parseBibFields()` 扫描器完成：

- `ENTRY_RE`: 匹配 `@type{key, ...}` 条目
- `parseBibFields()`: 逐字符扫描字段赋值，支持**任意深度嵌套花括号**（`title = {{MapReduce}: Simplified ...}`）、引号值（`title = "..."`）和裸值（`year = 1978`）；旧版扁平正则无法处理嵌套花括号导致标题截断的问题已修复
- 支持 `%` 行注释过滤
- 支持字段：`author`、`title`、`journal`（别名 `journaltitle`）、`booktitle`、`volume`、`number`、`pages`、`year`、`date`（BibLaTeX，自动提取年份）、`publisher`、`edition`、`url`、`doi`、`editor`、`school`、`institution`、`organization`、`howpublished`、`note`、`urldate`、`series`、`address`、`month`
- 所有键值自动 `.toLowerCase()` 以实现大小写不敏感匹配；字段值统一剥离保护性花括号并折叠空白

### 核心函数

所有函数位于 `src/lib/citation.ts`（1062 行，99 个测试用例在 `src/lib/citation.test.ts`）：

| 函数 | 签名 | 说明 |
|---|---|---|
| `parseBibtex` | `(content: string) => Map<string, BibEntry>` | 解析 BibTeX 文本（扫描器字段解析） |
| `resolveBibPath` | `(slug: string \| null) => string \| null` | slug → 文件路径，防遍历 |
| `loadBibFile` | `(path: string) => Map<string, BibEntry> \| null` | 静默读取 BibTeX 文件 |
| `loadCascadedEntries` | `(slug?: string \| null) => Map<string, BibEntry>` | 三级级联合并 |
| `processCitations` | `(markdown: string, options?: { postSlug?: string; nocite?: string[] }) => string` | 独立 Markdown 引用处理器 |
| `rehypeCitationPlugin` | `() => (tree: any, vfile: any) => void` | Rehype 插件，集成 vfile.path 与 frontmatter nocite |
| `generateBibliography` | `(cited: Map<string, number>, entries: Map<string, BibEntry>) => string` | 生成编号参考文献 HTML |

---

## 16. Database Schema

```sql
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_agent TEXT,
  referrer TEXT,
  country TEXT,
  city TEXT,
  visited_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_visits_path ON visits(path);
CREATE INDEX IF NOT EXISTS idx_visits_visited_at ON visits(visited_at);
CREATE INDEX IF NOT EXISTS idx_visits_ip_hash_path ON visits(ip_hash, path);
```

The table is auto-created on first DB connection via `db/migrations/001_create_visits.sql`. `db.ts` checks for the table's existence and applies the migration if needed.

---

## 17. Extension Guide

### Adding a Navigation Link

1. Add translation keys to `config.yaml` → `i18n.translations.zh` and `.en`
2. Add entry to `nav.links`:
   ```yaml
   - i18n_key: newPage
     href: /new-page
   ```
3. Create the page: `src/pages/new-page.astro`
4. Add `data-i18n="newPage"` to the link text

### Adding a Contact Platform

1. **Icon mode** — set `icon` (Font Awesome) or `custom_svg` (custom SVG):
   ```yaml
   - platform: "Mastodon"
     url: "https://mastodon.social/@you"
     label: "@you"
     icon: "fa-brands fa-mastodon"

   - platform: "Custom"
     url: "https://custom.example.com"
     label: "Custom"
     icon: ""
     custom_svg: "/icons/custom.svg"
   ```
2. **Text mode** — omit both `icon` and `custom_svg`:
   ```yaml
   - platform: "email"
     url: "mailto:you@example.com"
     label: "you [at] example [dot] com"
     # No icon → shows platform name text (supports i18n)
   ```

### Adding a Config Section

1. Add YAML block to `config.yaml`
2. Add TypeScript interface to `src/config.ts`
3. Add type to `AppConfig`
4. Add named export
5. Import in target component
