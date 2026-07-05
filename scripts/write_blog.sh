#!/bin/bash
set -euo pipefail

# =============================================================================
# write_blog.sh — Create a new blog post with frontmatter and asset directory
# =============================================================================
#
# Usage: ./scripts/write_blog.sh [OPTIONS] <post-slug>
#
# This script creates:
#   1. src/content/blog/YYYY-MM-DD-slug.mdx — the post with frontmatter
#   2. src/content/blog/YYYY-MM-DD-slug/    — asset directory (images, refs)
#   3. src/content/blog/YYYY-MM-DD-slug/references.bib — BibTeX references
#
# All frontmatter fields match the Zod schema in src/content.config.ts.
# =============================================================================

BLOG_DIR="src/content/blog"

# ── Defaults ────────────────────────────────────────────────────────────────
TITLE=""
TAG="tech"
LANG="zh"
EXCERPT=""
STATUS="draft"
SHOW_TOC="true"
DATE=$(date +%Y-%m-%d)
SLUG=""

# ── Usage ───────────────────────────────────────────────────────────────────
usage() {
    cat << 'EOF'
Usage: write_blog.sh [OPTIONS] <post-slug>

Create a new blog post with frontmatter and an asset subdirectory for
images and references.

OPTIONS:
  --title, -t TEXT       Post title (required for publish; may be empty for draft)
  --tag, -g TAG          Category: tech | life | math (default: tech)
  --lang, -l LANG        Language: zh | en (default: zh)
  --excerpt, -e TEXT     Brief summary shown on the blog list
  --status, -s STATUS    Visibility: publish | draft (default: draft)
  --show-toc             Show table of contents (default)
  --no-show-toc          Hide table of contents on the post page
  --date, -d YYYY-MM-DD  Override publish date (default: today)
  --help, -h             Print this help and exit

EXAMPLES:
  # Quick draft
  ./scripts/write_blog.sh --title "My Draft" my-draft-post

  # Publish-ready with all options
  ./scripts/write_blog.sh --title "A Technical Deep Dive" \\
      --tag tech --lang en --excerpt "Explaining how X works under the hood." \\
      --status publish my-tech-post

  # Life post in Chinese, no TOC, custom date
  ./scripts/write_blog.sh --title "周末徒步" --tag life --lang zh \\
      --excerpt "杭州九溪十八涧的春天。" --no-show-toc \\
      --date 2026-04-20 weekend-hike
EOF
    exit 0
}

# ── CLI parsing ─────────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
    case "$1" in
        --help|-h)
            usage
            ;;
        --title|-t)
            TITLE="$2"; shift 2
            ;;
        --tag|-g)
            TAG="$2"; shift 2
            ;;
        --lang|-l)
            LANG="$2"; shift 2
            ;;
        --excerpt|-e)
            EXCERPT="$2"; shift 2
            ;;
        --status|-s)
            STATUS="$2"; shift 2
            ;;
        --show-toc)
            SHOW_TOC="true"; shift
            ;;
        --no-show-toc)
            SHOW_TOC="false"; shift
            ;;
        --date|-d)
            DATE="$2"; shift 2
            ;;
        --*)
            echo "Error: unknown option '$1'. Use --help for usage." >&2
            exit 1
            ;;
        -*)
            echo "Error: unknown option '$1'. Use --help for usage." >&2
            exit 1
            ;;
        *)
            # First non-option argument is the slug
            if [[ -z "$SLUG" ]]; then
                SLUG="$1"
            else
                echo "Error: unexpected extra argument '$1' (slug already set to '$SLUG')" >&2
                exit 1
            fi
            shift
            ;;
    esac
done

# ── Validation ──────────────────────────────────────────────────────────────

# Slug is required
if [[ -z "$SLUG" ]]; then
    echo "Error: <post-slug> is required." >&2
    echo ""
    usage
fi

# Sanitize slug: lowercase, spaces → hyphens, strip non-alphanumeric/- chars
ORIGINAL_SLUG="$SLUG"
SLUG=$(echo "$SLUG" | tr '[:upper:]' '[:lower:]' | tr ' ' '-' | sed 's/[^a-z0-9-]//g')
if [[ "$SLUG" != "$ORIGINAL_SLUG" ]]; then
    echo "  ℹ Slug sanitized: '$ORIGINAL_SLUG' → '$SLUG'"
fi

if [[ -z "$SLUG" ]]; then
    echo "Error: slug is empty after sanitization." >&2
    exit 1
fi

# Validate tag against allowed enum values
if [[ ! "$TAG" =~ ^(tech|life|math)$ ]]; then
    echo "Error: tag '$TAG' is invalid. Must be one of: tech, life, math" >&2
    exit 1
fi

# Validate lang against allowed enum values
if [[ ! "$LANG" =~ ^(zh|en)$ ]]; then
    echo "Error: lang '$LANG' is invalid. Must be one of: zh, en" >&2
    exit 1
fi

# Validate status against allowed enum values
if [[ ! "$STATUS" =~ ^(publish|draft)$ ]]; then
    echo "Error: status '$STATUS' is invalid. Must be one of: publish, draft" >&2
    exit 1
fi

# Validate date format (YYYY-MM-DD)
if [[ ! "$DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
    echo "Error: date '$DATE' is invalid. Must be YYYY-MM-DD format." >&2
    exit 1
fi

# ── Build paths ─────────────────────────────────────────────────────────────
FILENAME="${DATE}-${SLUG}-${LANG}"
POST_PATH="${BLOG_DIR}/${FILENAME}.md"
ASSET_DIR="${BLOG_DIR}/${FILENAME}"

# ── Create blog post ────────────────────────────────────────────────────────
if [[ ! -f "$POST_PATH" ]]; then
    cat > "$POST_PATH" << EOF
---
title: "${TITLE}"
date: ${DATE}
tag: "${TAG}"
excerpt: "${EXCERPT}"
lang: ${LANG}
showToc: ${SHOW_TOC}
status: ${STATUS}
---

EOF
    echo "  ✓ Created $POST_PATH"
else
    echo "  ⚠ Already exists: $POST_PATH"
fi

# ── Create asset directory and references.bib ──────────────────────────────
mkdir -p "$ASSET_DIR"

BIB_PATH="${ASSET_DIR}/references.bib"
if [[ ! -f "$BIB_PATH" ]]; then
    cat > "$BIB_PATH" << 'BIBEOF'
% =============================================================================
% Per-post references
% Usage: cite with [@key], @key, or [-@key] in your post
% =============================================================================

BIBEOF
    echo "  ✓ Created $BIB_PATH"
else
    echo "  ⚠ Already exists: $BIB_PATH"
fi

# ── Summary ─────────────────────────────────────────────────────────────────
echo ""
echo "Next steps:"
echo "  1. Edit $POST_PATH"
echo "  2. Place images in ${ASSET_DIR}/"
echo "  3. Add BibTeX entries to $BIB_PATH if needed"
echo "  4. Commit changes:"
echo "     cd $BLOG_DIR && git add . && git commit -m \"add $FILENAME\" && git push"
echo "     cd \$(git rev-parse --show-toplevel) && git add $BLOG_DIR && git commit -m \"update blog submodule\""
