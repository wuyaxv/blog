# wuyaxv

Personal blog — Astro 7 + MDX + Turso + ECharts.

## Features

- **Blog**: MDX (Markdown + KaTeX math + syntax highlighting), Content Collections with Zod validation
- **Visit tracking**: Opt-in self-hosted PV/UV tracking — no third-party analytics. Toggled via `tracking.enabled` in `config.yaml`
- **Admin dashboard**: ECharts charts (timeline, geo distribution, page ranking, realtime feed), JWT-free auth with client-side SHA-256
- **Internationalization**: Chinese/English UI toggle, cookie-persisted, `data-i18n` attribute-driven
- **Dark theme**: CSS custom properties, `prefers-color-scheme` with localStorage override
- **Theme-aware images**: Bare filenames resolve to the post's asset directory; a `-dark.<ext>` file next to an image is auto-switched in dark mode (only declare the light version)
- **SEO**: Sitemap, RSS, Open Graph, JSON-LD structured data, canonical URLs
- **Config-driven**: Single `config.yaml` root config with TypeScript types via `src/config.ts`
- **Contacts**: YAML-configured list, icon mode (FA7 self-hosted / custom SVG) or text mode
- **Asset caching**: Font Awesome copied from npm to `public/assets/fa/` at build time

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Astro 7 |
| Content | MDX + Content Collections (Content Layer API) |
| Database | Turso (libsql) |
| Charts | ECharts 6 |
| Math | KaTeX (remark-math + rehype-katex) |
| Icons | Font Awesome 7 (self-hosted) |
| Deployment | Vercel, Docker |
| Styling | Pure CSS (CSS custom properties, no framework) |
| Language | TypeScript |
| Config | YAML (`config.yaml`) |

## Project Structure

```
site/
├── config.yaml                    # Root config (site, theme, SEO, i18n, nav, contacts, tracking)
├── astro.config.ts                # Astro config (integrations, adapter, Shiki, env prefix)
├── vercel.json                    # HTTP security headers
├── package.json                   # Dependencies + scripts
├── Dockerfile                     # Multi-stage: node:22-alpine → caddy:2-alpine
├── Dockerfile.ssr                 # SSR mode: node:22-alpine
├── docker-compose.yml             # Docker Compose (static + SSR profiles)
├── scripts/
│   ├── cache-assets.js            # Copies FA CSS + webfonts to public/assets/fa/
│   └── write_blog.sh              # Creates posts (--list: interactive mirror creation)
├── db/
│   └── migrations/
│       └── 001_create_visits.sql  # Turso schema (auto-applied on first connection)
├── public/
│   ├── favicon.svg
│   └── icons/                     # Custom SVG icons (e.g. 小红书)
├── src/
│   ├── config.ts                  # YAML config loader with TypeScript interfaces
│   ├── content.config.ts          # Content Collection schema (Zod, Content Layer API)
│   ├── content/blog/              # MDX blog posts
│   ├── components/                # .astro components (UI building blocks)
│   ├── layouts/                   # Base.astro, Admin.astro
│   ├── lib/                       # Server-side modules (db, stats, auth, i18n, geoip, ratelimit)
│   ├── pages/                     # File-based routes + API endpoints
│   └── styles/global.css          # All styles + CSS custom properties
└── docs/                          # Documentation
    ├── ARCHITECTURE.md
    ├── USER_GUIDE.md
    ├── DEPLOY.md
    ├── DOCKER.md
    ├── CITATIONS.md
    └── MDX_IMAGES.md
```

## Quick Start

```bash
npm install        # Installs dependencies (including Font Awesome → node_modules)
npm run dev        # Starts dev server (auto-runs cache-assets)
npm run build      # Type check + asset caching + build
npm run preview    # Previews build output
```

Each command triggers `scripts/cache-assets.js` before execution, copying Font Awesome CSS and webfonts from `node_modules` to `public/assets/fa/`.

## Configuration

All site configuration lives in `config.yaml`. `src/config.ts` parses it with full TypeScript types.

| Section | Controls |
|---|---|
| `site` | Title, description, favicon, OG image |
| `theme` | Default theme (`light` / `dark`) |
| `seo` | robots, Twitter Card |
| `fonts` | Google Fonts URL, KaTeX CDN, Font Awesome path |
| `i18n` | Default language, cookie name, Chinese/English translations |
| `nav` | Navigation links (i18n key + href) |
| `about` | Bilingual bio for About page |
| `contacts` | Contact list (platform, URL, label, icon or text mode) |
| `footer` | Copyright holder, blog URL |
| `tracking` | Visit tracking toggle (`enabled: true/false`) |

Changes to `config.yaml` are picked up automatically by the dev server.

## Environment Variables

Create `.env` from `.env.example`:

```env
# Turso database (required when tracking is enabled)
TURSO_DB_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your-turso-auth-token

# Admin dashboard password
ADMIN_PASSWORD=your-admin-password

# IP encryption key (required when tracking is enabled, 32-byte hex)
ENCRYPTION_KEY=your-random-encryption-key
```

The visit tracking switch is controlled by `tracking.enabled` in `config.yaml`, not an environment variable.

## Database Setup

```bash
brew install tursodatabase/tap/turso
turso db create site
turso db shell site < db/migrations/001_create_visits.sql
```

The `visits` table is also auto-created on first database connection via the migration in `db/migrations/`.

## Writing Posts

Use the scaffold script (creates frontmatter, asset dir, and `references.bib`):

```bash
./scripts/write_blog.sh --title "Post Title" my-post        # Chinese → YYYY-MM-DD-my-post.md
./scripts/write_blog.sh --title "Title" --lang en my-post   # English → YYYY-MM-DD-my-post-en.md
./scripts/write_blog.sh --title "Note" --share my-note      # Share-only → share/YYYY-MM-DD-my-note.md
./scripts/write_blog.sh --list                              # list posts, create zh↔en mirrors interactively
```

Bilingual pairs share date + slug; the English version appends `-en`. In the blog list, a paired post shows only the version matching the UI language; unpaired posts always show. Posts can also be created manually in `src/content/blog/` with the naming convention `YYYY-MM-DD-slug.mdx`:

```mdx
---
title: "Post Title"
date: 2026-05-15
tag: "tech"
excerpt: "Brief summary shown on the blog list"
lang: zh
status: publish
---

Content starts here. Code blocks, math, citations — all supported.

$$ E = mc^2 $$
```

Markdown and MDX support GFM footnotes: use `[^note]` in the body and `[^note]: Footnote content` for the definition. Numbered superscripts link to an ordered list before the license and bibliography.

Jupyter notebooks stored in a post's asset directory can be linked with `[the notebook](analysis.ipynb)`. The link opens a static, sanitized reader powered by notebookjs; no Python runtime or notebook JavaScript execution is required.

Supported `tag` values: `tech`, `life`, `math`. `status` accepts only `publish` (the default) and `draft`. Add `redirect: "https://example.com"` to make the homepage title open that URL instead of the post; the normal post route remains available. To share an unlisted post at `/share/<slug>`, place the post and its same-named asset directory in `src/content/blog/share/`; `status: share` is not supported. Add `standalone: true` there to remove blog navigation while keeping language and theme controls on desktop and mobile.

The frontmatter schema is validated at build time. Invalid fields cause a build error.

## Adding Contacts

Edit the `contacts` list in `config.yaml`:

```yaml
contacts:
  # Icon mode (Font Awesome)
  - platform: "GitHub"
    url: "https://github.com/yourname"
    label: "@yourname"
    icon: "fa-brands fa-github"

  # Icon mode (custom SVG)
  - platform: "小红书"
    url: "https://www.xiaohongshu.com/user/profile/xxx"
    label: "小红书"
    icon: ""
    custom_svg: "/icons/xiaohongshu.svg"

  # Text mode (no icon) — shows platform name as text label
  - platform: "email"
    url: "mailto:you@example.com"
    label: "you [at] example [dot] com"
```

- `label`: Link display text for all contacts (including email — use it for obfuscation)
- `icon`: Font Awesome 7 class name ([icon search](https://fontawesome.com/search?o=r&m=free)) — sets icon mode
- `custom_svg`: Place SVG in `public/icons/`, reference as `/icons/xxx.svg` — sets icon mode
- **Text mode**: Omit both `icon` and `custom_svg` — platform name shown as text (supports i18n)

## Deployment

| Platform | Method | Docs |
|---|---|---|
| Vercel | Git integration, auto-deploy on push | [DEPLOY.md §1](docs/DEPLOY.md#1-vercel) |
| Docker (static) | Caddy 2 Alpine (~25MB) | [DOCKER.md](docs/DOCKER.md) |
| Docker (SSR) | Node.js 22 Alpine (~90MB) | [DOCKER.md §8](docs/DOCKER.md#8-静态模式-vs-ssr-模式) |
| Self-hosted | Node.js server via systemd | [DEPLOY.md §2](docs/DEPLOY.md#2-本地部署-maclinux) |

### CI / Testing

```bash
npm test          # Unit tests (Vitest)
```

GitHub Actions runs type checking, build, and tests on every push (`.github/workflows/ci.yml`).

## Admin Dashboard

Navigate to `/admin/login`, enter `ADMIN_PASSWORD`, and access the stats dashboard with ECharts visualizations: timeline charts, geographic distribution, page rankings, and a realtime visit feed.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — tech architecture, security, component tree, API design
- [User Guide](docs/USER_GUIDE.md) — writing guide, frontmatter reference, deployment, FAQ
- [Deployment](docs/DEPLOY.md) — Vercel, self-hosted, Docker deployment
- [Docker](docs/DOCKER.md) — Docker build, configuration, operation
- [MDX Images](docs/MDX_IMAGES.md) — image embedding, scaling, responsive images
- [Citations](docs/CITATIONS.md) — BibTeX citations, auto-generated reference lists
- [Pseudocode](docs/PSEUDOCODE.md) — algorithm2e-style pseudocode blocks (pseudocode.js)
- [License](docs/LICENSE.md) — per-post license declarations (Creative Commons & mainstream licenses)
- [Sharing](docs/SHARING.md) — share-directory posts, standalone pages, cross-post links, file attachments
- [Notebooks](docs/NOTEBOOKS.md) — static, sanitized Jupyter Notebook reader for linked `.ipynb` assets

## License

MIT
