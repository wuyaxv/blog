#!/bin/bash
set -euo pipefail

# =============================================================================
# write_blog.sh — Create a new blog post, or list posts and create mirrors
# =============================================================================
#
# Usage: ./scripts/write_blog.sh [OPTIONS] <post-slug>
#        ./scripts/write_blog.sh --list
#
# Create mode creates:
#   1. src/content/blog/YYYY-MM-DD-slug.md    — the post with frontmatter
#      (English posts get an -en suffix: YYYY-MM-DD-slug-en.md)
#      With --no-date the file is just slug.md / slug-en.md and the
#      frontmatter has no date field (undated/timeless posts).
#      --share places the post under src/content/share/ instead.
#   2. src/content/blog/YYYY-MM-DD-slug/      — asset directory (images, refs)
#   3. src/content/blog/YYYY-MM-DD-slug/references.bib — BibTeX references
#      Steps 2+3 are skipped with --no-dir (only the .md file is written).
#
# List mode (--list) shows a numbered table of posts in the blog and share
# directories and lets
# you pick one to create its bilingual mirror: a Chinese post foo.md gets an
# English mirror foo-en.md (lang: en), an English post foo-en.md gets a
# Chinese mirror foo.md (lang: zh). The mirror copies the source frontmatter
# verbatim except lang (flipped) and status (forced to draft); the body is
# left empty. The mirror asset dir + references.bib are created as well.
#
# All frontmatter fields match the Zod schema in src/content.config.ts.
# BLOG_DIR / SHARE_DIR override the public/share content directories.
# =============================================================================

BLOG_DIR="${BLOG_DIR:-src/content/blog}"
SHARE_DIR="${SHARE_DIR:-src/content/share}"

# ── Defaults ────────────────────────────────────────────────────────────────
TITLE=""
TAG="tech"
LANG="zh"
EXCERPT=""
STATUS="draft"
SHOW_TOC="true"
DATE=$(date +%Y-%m-%d)
DATE_EXPLICIT=""
NO_DATE="false"
NO_DIR="false"
SHARE="false"
STANDALONE="false"
SLUG=""
LIST_MODE="false"
CREATE_OPT_SEEN=""

# ── Usage ───────────────────────────────────────────────────────────────────
usage() {
    cat << 'EOF'
Usage: write_blog.sh [OPTIONS] <post-slug>
       write_blog.sh --list

Create a new blog post with frontmatter and an asset subdirectory for
images and references — or list existing posts and create a bilingual
mirror of one.

FILENAME RULE (bilingual pairs share date + slug):
  Chinese (default): YYYY-MM-DD-slug.md     (no suffix)
  English:           YYYY-MM-DD-slug-en.md  (-en suffix)
  With --no-date the date prefix is omitted: slug.md / slug-en.md.
  The frontmatter lang field (zh | en) tells the two versions apart.

OPTIONS:
  --title, -t TEXT       Post title (required for publish; may be empty for draft)
  --tag, -g TAG          Category: tech | life | math (default: tech)
  --lang, -l LANG        Language: zh | en (default: zh)
                         zh → <date>-<slug>.md, en → <date>-<slug>-en.md
  --excerpt, -e TEXT     Brief summary shown on the blog list
  --status, -s STATUS    Visibility: publish | draft (default: draft)
                         Sharing is controlled by --share, not frontmatter
  --show-toc             Show table of contents (default)
  --no-show-toc          Hide table of contents on the post page
  --date, -d YYYY-MM-DD  Override publish date (default: today)
  --no-date              Undated post: no date prefix in the filename and no
                         date field in frontmatter (timeless notes)
  --no-dir               Do not create the asset directory or references.bib;
                         only the .md file is written
  --share                Create the post and its asset directory under
                         src/content/share; non-draft posts are unlisted
                         and reachable at /share/<slug>
  --standalone           Write standalone: true in frontmatter (use with
                         --share): the page drops the menu, back-to-blog link
                         and footer so readers cannot reach the rest of the
                         blog from the shared page
  --list, -L             List posts, pick one, create its bilingual mirror
                         (cannot be combined with a slug or create options)
  --help, -h             Print this help and exit

LIST MODE:
  Scans top-level *.md/*.mdx files in the blog dir and share/ and prints a numbered
  table: index, filename, lang, status, mirror, title. On a TTY you get an
  interactive selector (↑/↓ or k/j to move, Enter to select, q/Esc to
  quit); when piped, it reads a selection number from stdin (empty/EOF
  exits). After selection, confirm with 'y' to create the mirror post:
  the source frontmatter is copied verbatim except lang (flipped) and
  status (forced to draft), the body is left empty, and the mirror asset
  dir + references.bib are created (bib copied from the source post when
  present, template otherwise).

ENVIRONMENT:
  BLOG_DIR               Public content directory (default: src/content/blog)
  SHARE_DIR              Share content directory (default: src/content/share)

EXAMPLES:
  # Quick draft (Chinese, file: <today>-my-draft-post.md)
  ./scripts/write_blog.sh --title "My Draft" my-draft-post

  # Publish-ready English post (file: <today>-my-tech-post-en.md)
  ./scripts/write_blog.sh --title "A Technical Deep Dive" \
      --tag tech --lang en --excerpt "Explaining how X works under the hood." \
      --status publish my-tech-post

  # Life post in Chinese, no TOC, custom date
  ./scripts/write_blog.sh --title "周末徒步" --tag life --lang zh \
      --excerpt "杭州九溪十八涧的春天。" --no-show-toc \
      --date 2026-04-20 weekend-hike

  # Undated note, no asset directory (file: math-notes.md)
  ./scripts/write_blog.sh --title "数学笔记" --no-date --no-dir math-notes

  # Share-directory post (unlisted, reachable at /share/<slug>)
  ./scripts/write_blog.sh --title "Some Theorem" --share --status publish some-theorem

  # Standalone share page: no menu, back link or footer
  ./scripts/write_blog.sh --title "Some Theorem" --share --standalone some-theorem

  # List posts and create a bilingual mirror of one
  ./scripts/write_blog.sh --list
EOF
    exit 0
}

# ── Shared helpers ──────────────────────────────────────────────────────────
write_bib_template() {
    cat > "$1" << 'BIBEOF'
% =============================================================================
% Per-post references
% Usage: cite with [@key], @key, or [-@key] in your post
% =============================================================================

BIBEOF
}

# ── List mode: state ────────────────────────────────────────────────────────
COUNT=0
FILES=(); STEMS=(); EXTS=(); POST_DIRS=(); POST_DISPS=()
POST_LANGS=(); POST_STATUSES=(); POST_TITLES=()
MIRROR_STEMS=(); MIRROR_DISPS=(); MIRROR_PATHS=()
TABLE_LINES=0
SELECT_IDX=-1
SAVED_STTY=""

# Print the unquoted value of a top-level frontmatter field (empty if absent).
get_fm_field() {
    awk -v field="$2" -v sq="'" '
        NR == 1 && $0 ~ /^---[[:space:]]*$/ { infm = 1; next }
        infm && $0 ~ /^---[[:space:]]*$/    { exit }
        infm && index($0, field ":") == 1 {
            line = $0
            sub("^" field ":[[:space:]]*", "", line)
            sub(/[[:space:]]*$/, "", line)
            first = substr(line, 1, 1)
            last  = substr(line, length(line), 1)
            if (length(line) >= 2 && ((first == "\"" && last == "\"") || (first == sq && last == sq)))
                line = substr(line, 2, length(line) - 2)
            print line
            exit
        }
    ' "$1"
}

# Scan top-level *.md/*.mdx in BLOG_DIR and SHARE_DIR.
build_post_list() {
    FILES=(); STEMS=(); EXTS=(); POST_DIRS=(); POST_DISPS=()
    POST_LANGS=(); POST_STATUSES=(); POST_TITLES=()
    MIRROR_STEMS=(); MIRROR_DISPS=(); MIRROR_PATHS=()
    COUNT=0
    local all=()
    shopt -s nullglob
    all+=( "$BLOG_DIR"/*.md "$BLOG_DIR"/*.mdx "$SHARE_DIR"/*.md "$SHARE_DIR"/*.mdx )
    shopt -u nullglob
    if (( ${#all[@]} == 0 )); then
        return 0
    fi
    local f base stem ext lang status title mstem mdisp dir scope other_dir other_scope mpath
    while IFS= read -r f; do
        FILES+=( "$f" )
    done < <(printf '%s\n' "${all[@]}" | LC_ALL=C sort)
    for f in "${FILES[@]}"; do
        base=${f##*/}
        dir=${f%/*}
        scope=""
        other_dir="$SHARE_DIR"
        other_scope="share/"
        if [[ "$dir" == "$SHARE_DIR" ]]; then
            scope="share/"
            other_dir="$BLOG_DIR"
            other_scope=""
        fi
        stem=${base%.*}
        ext=${base##*.}
        lang=$(get_fm_field "$f" lang)
        if [[ -z "$lang" ]]; then
            if [[ "$stem" == *-en ]]; then lang="en"; else lang="zh"; fi
        fi
        status=$(get_fm_field "$f" status)
        if [[ -z "$status" ]]; then status="publish"; fi
        if [[ -n "$scope" && "$status" != "draft" ]]; then status="share"; fi
        title=$(get_fm_field "$f" title)
        if [[ -z "$title" ]]; then title="-"; fi
        if [[ "$stem" == *-en ]]; then mstem="${stem%-en}"; else mstem="${stem}-en"; fi
        mpath=""
        if [[ -f "$dir/${mstem}.${ext}" ]]; then
            mpath="$dir/${mstem}.${ext}"
            mdisp="${scope}${mstem}.${ext}"
        elif [[ -f "$other_dir/${mstem}.${ext}" ]]; then
            mpath="$other_dir/${mstem}.${ext}"
            mdisp="${other_scope}${mstem}.${ext}"
        else
            mdisp="-"
        fi
        STEMS+=( "$stem" );       EXTS+=( "$ext" ); POST_DIRS+=( "$dir" )
        POST_DISPS+=( "${scope}${stem}.${ext}" )
        POST_LANGS+=( "$lang" );  POST_STATUSES+=( "$status" ); POST_TITLES+=( "$title" )
        MIRROR_STEMS+=( "$mstem" ); MIRROR_DISPS+=( "$mdisp" ); MIRROR_PATHS+=( "$mpath" )
    done
    COUNT=${#FILES[@]}
}

# ── List mode: table & selector ─────────────────────────────────────────────
# Print the numbered table; $1 is the cursor row (0-based) or -1 for none.
print_table() {
    local cursor=$1 i mark
    local wf=4 wm=6
    for (( i = 0; i < COUNT; i++ )); do
        if (( ${#POST_DISPS[$i]} > wf )); then wf=${#POST_DISPS[$i]}; fi
        if (( ${#MIRROR_DISPS[$i]} > wm )); then wm=${#MIRROR_DISPS[$i]}; fi
    done
    printf '  %-3s %-*s %-5s %-8s %-*s %s\n' "#" "$wf" "FILE" "LANG" "STATUS" "$wm" "MIRROR" "TITLE"
    printf '  %s\n' "$(printf '%*s' $(( wf + wm + 26 )) '' | tr ' ' '-')"
    for (( i = 0; i < COUNT; i++ )); do
        if (( i == cursor )); then mark="> "; else mark="  "; fi
        printf '%s%-3s %-*s %-5s %-8s %-*s %s\n' \
            "$mark" "$(( i + 1 ))" \
            "$wf" "${POST_DISPS[$i]}" "${POST_LANGS[$i]}" "${POST_STATUSES[$i]}" \
            "$wm" "${MIRROR_DISPS[$i]}" "${POST_TITLES[$i]}"
    done
    TABLE_LINES=$(( COUNT + 2 ))
}

restore_terminal() {
    if [[ -n "${SAVED_STTY:-}" ]]; then stty "$SAVED_STTY" 2>/dev/null; fi
    tput cnorm 2>/dev/null
    return 0
}

# TTY-only selector: arrow keys / k/j move the > cursor, Enter selects,
# q or Esc quits. Shared logic (list building, mirror creation) stays in
# cmd_list so the non-TTY path exercises the same code.
interactive_select() {
    local sel=0 key seq
    local lines
    SAVED_STTY=$(stty -g 2>/dev/null || true)
    stty -icanon -echo 2>/dev/null || true
    tput civis 2>/dev/null || true
    trap restore_terminal EXIT
    print_table "$sel"
    printf '  up/down or k/j: move | Enter: select | q/Esc: quit\n'
    lines=$(( TABLE_LINES + 1 ))
    while true; do
        if ! IFS= read -rsn1 key; then SELECT_IDX=-1; break; fi
        case "$key" in
            q|Q)
                SELECT_IDX=-1; break ;;
            k)
                if (( sel > 0 )); then sel=$(( sel - 1 )); fi ;;
            j)
                if (( sel < COUNT - 1 )); then sel=$(( sel + 1 )); fi ;;
            $'\x1b')
                seq=""
                IFS= read -rsn2 -t 0.05 seq || true
                case "$seq" in
                    '[A'|'OA') if (( sel > 0 )); then sel=$(( sel - 1 )); fi ;;
                    '[B'|'OB') if (( sel < COUNT - 1 )); then sel=$(( sel + 1 )); fi ;;
                    '') SELECT_IDX=-1; break ;;
                esac
                ;;
            "")
                SELECT_IDX=$sel; break ;;
        esac
        printf '\033[%dA\r' "$lines"
        print_table "$sel"
        printf '  up/down or k/j: move | Enter: select | q/Esc: quit\n'
    done
    restore_terminal
    trap - EXIT
    SAVED_STTY=""
    [[ "$SELECT_IDX" -ge 0 ]]
}

# ── List mode: mirror creation ──────────────────────────────────────────────
# Emit mirror content for source file $1 with mirror lang $2: the source
# frontmatter is copied verbatim except lang (set to $2, inserted after the
# opening fence if absent) and status (forced to draft, inserted after the
# lang line if absent); the body is replaced by a single blank line.
mirror_content() {
    awk -v ml="$2" '
        NR == 1 && $0 ~ /^---[[:space:]]*$/ { infm = 1; next }
        infm == 1 && $0 ~ /^---[[:space:]]*$/ { infm = 2; next }
        infm == 1 { fm[n++] = $0; next }
        { next }
        END {
            li = -1; si = -1
            for (i = 0; i < n; i++) {
                if (fm[i] ~ /^lang:/)   li = i
                if (fm[i] ~ /^status:/) si = i
            }
            print "---"
            if (li == -1) {
                print "lang: " ml
                if (si == -1) print "status: draft"
            }
            for (i = 0; i < n; i++) {
                if (i == li) {
                    print "lang: " ml
                    if (si == -1) print "status: draft"
                } else if (i == si) {
                    print "status: draft"
                } else {
                    print fm[i]
                }
            }
            print "---"
            print ""
        }
    ' "$1"
}

create_mirror() {
    local idx=$1 mlang=$2
    local stem=${STEMS[$idx]} ext=${EXTS[$idx]} mstem=${MIRROR_STEMS[$idx]}
    local src=${FILES[$idx]} dir=${POST_DIRS[$idx]}
    local mpath="$dir/${mstem}.${ext}"
    mirror_content "$src" "$mlang" > "$mpath"
    echo "  ✓ Created $mpath (lang: ${mlang}, status: draft)"
    local mdir="$dir/$mstem"
    mkdir -p "$mdir"
    local sbib="$dir/${stem}/references.bib"
    local mbib="${mdir}/references.bib"
    if [[ -f "$mbib" ]]; then
        echo "  ⚠ Already exists: $mbib"
    elif [[ -f "$sbib" ]]; then
        cp "$sbib" "$mbib"
        echo "  ✓ Created $mbib (copied from $sbib)"
    else
        write_bib_template "$mbib"
        echo "  ✓ Created $mbib"
    fi
    echo ""
    echo "Next steps:"
    echo "  1. Edit $mpath (translate the ${POST_LANGS[$idx]} original)"
    echo "  2. The mirror is created as status: draft — it has no public route"
    if [[ "$dir" == "$SHARE_DIR" ]]; then
        echo "     until you set status: publish (it then remains share-only)."
    else
        echo "     or language switch until you set status: publish."
    fi
    echo "  3. Place images in ${mdir}/"
    echo "  4. Add BibTeX entries to $mbib if needed"
    echo "  5. Commit changes:"
    if [[ "$dir" == "$SHARE_DIR" ]]; then
        echo "     cd \$(git rev-parse --show-toplevel) && git add $SHARE_DIR && git commit -m \"add ${mstem}\" && git push"
    else
        echo "     cd $BLOG_DIR && git add . && git commit -m \"add ${mstem}\" && git push"
    fi
}

# Show the selected post's info and, after confirmation, create its mirror.
handle_selection() {
    local idx=$1
    local stem=${STEMS[$idx]} ext=${EXTS[$idx]} dir=${POST_DIRS[$idx]}
    local mstem=${MIRROR_STEMS[$idx]} mlang scope=""
    if [[ "$dir" == "$SHARE_DIR" ]]; then scope="share/"; fi
    if [[ "$stem" == *-en ]]; then mlang="zh"; else mlang="en"; fi
    echo ""
    echo "  Selected: ${POST_DISPS[$idx]}"
    echo "    Title:  ${POST_TITLES[$idx]}"
    echo "    Lang:   ${POST_LANGS[$idx]}"
    echo "    Status: ${POST_STATUSES[$idx]}"
    echo "    Mirror: ${scope}${mstem}.${ext} (lang: ${mlang})"
    if [[ -n "${MIRROR_PATHS[$idx]}" ]]; then
        echo "  ⚠ Mirror already exists: ${MIRROR_PATHS[$idx]}"
        return 0
    fi
    local ans=""
    printf '  Create mirror? [y/N] '
    read -r ans || true
    if [[ ! "$ans" =~ ^[yY]([eE][sS])?$ ]]; then
        echo "  Skipped."
        return 0
    fi
    create_mirror "$idx" "$mlang"
}

cmd_list() {
    while true; do
        build_post_list
        if (( COUNT == 0 )); then
            echo "  ℹ No posts found in $BLOG_DIR"
            exit 0
        fi
        if [[ -t 0 && -t 1 ]]; then
            if ! interactive_select; then
                exit 0
            fi
        else
            print_table -1
            printf '  Enter a number to select (empty to quit): '
            local num=""
            read -r num || true
            if [[ -z "$num" ]]; then exit 0; fi
            if [[ ! "$num" =~ ^[0-9]+$ ]] || (( num < 1 || num > COUNT )); then
                echo "Error: invalid selection '$num' (expected 1-$COUNT)." >&2
                exit 1
            fi
            SELECT_IDX=$(( num - 1 ))
        fi
        handle_selection "$SELECT_IDX"
        if [[ -t 0 && -t 1 ]]; then
            echo ""
        else
            exit 0
        fi
    done
}

# ── CLI parsing ─────────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
    case "$1" in
        --help|-h)
            usage
            ;;
        --list|-L)
            LIST_MODE="true"; shift
            ;;
        --title|-t)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            TITLE="$2"; shift 2
            ;;
        --tag|-g)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            TAG="$2"; shift 2
            ;;
        --lang|-l)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            LANG="$2"; shift 2
            ;;
        --excerpt|-e)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            EXCERPT="$2"; shift 2
            ;;
        --status|-s)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            STATUS="$2"; shift 2
            ;;
        --show-toc)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            SHOW_TOC="true"; shift
            ;;
        --no-show-toc)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            SHOW_TOC="false"; shift
            ;;
        --date|-d)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            DATE="$2"; DATE_EXPLICIT="true"; shift 2
            ;;
        --no-date)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            NO_DATE="true"; shift
            ;;
        --no-dir)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            NO_DIR="true"; shift
            ;;
        --share)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            SHARE="true"; shift
            ;;
        --standalone)
            if [[ -z "$CREATE_OPT_SEEN" ]]; then CREATE_OPT_SEEN="$1"; fi
            STANDALONE="true"; shift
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

# ── List mode dispatch ──────────────────────────────────────────────────────
if [[ "$LIST_MODE" == "true" ]]; then
    if [[ -n "$SLUG" ]]; then
        echo "Error: --list cannot be combined with a slug ('$SLUG')." >&2
        exit 1
    fi
    if [[ -n "$CREATE_OPT_SEEN" ]]; then
        echo "Error: --list cannot be combined with create option '$CREATE_OPT_SEEN'." >&2
        exit 1
    fi
    cmd_list
fi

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
    echo "Error: status '$STATUS' is invalid. Must be one of: publish, draft. Use --share to create a share post." >&2
    exit 1
fi

# standalone only takes effect in the share directory
if [[ "$STANDALONE" == "true" && "$SHARE" != "true" ]]; then
    echo "  ℹ Note: standalone only takes effect with --share."
fi

# --no-date cannot be combined with an explicit --date
if [[ "$NO_DATE" == "true" && -n "$DATE_EXPLICIT" ]]; then
    echo "Error: --no-date cannot be combined with --date." >&2
    exit 1
fi

# Validate date format (YYYY-MM-DD) when a date is used
if [[ "$NO_DATE" != "true" && ! "$DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
    echo "Error: date '$DATE' is invalid. Must be YYYY-MM-DD format." >&2
    exit 1
fi

# ── Build paths ─────────────────────────────────────────────────────────────
# Bilingual convention: Chinese posts have no suffix, English posts get -en.
if [[ "$LANG" == "en" ]]; then
    FILENAME="${DATE}-${SLUG}-en"
else
    FILENAME="${DATE}-${SLUG}"
fi
if [[ "$NO_DATE" == "true" ]]; then
    if [[ "$LANG" == "en" ]]; then
        FILENAME="${SLUG}-en"
    else
        FILENAME="${SLUG}"
    fi
fi
OUTPUT_DIR="$BLOG_DIR"
if [[ "$SHARE" == "true" ]]; then
    OUTPUT_DIR="$SHARE_DIR"
fi
POST_PATH="${OUTPUT_DIR}/${FILENAME}.md"
ASSET_DIR="${OUTPUT_DIR}/${FILENAME}"

# ── Create blog post ────────────────────────────────────────────────────────
mkdir -p "$OUTPUT_DIR"
if [[ ! -f "$POST_PATH" ]]; then
    {
        echo "---"
        echo "title: \"${TITLE}\""
        if [[ "$NO_DATE" != "true" ]]; then
            echo "date: ${DATE}"
        fi
        echo "tag: \"${TAG}\""
        echo "excerpt: \"${EXCERPT}\""
        echo "lang: ${LANG}"
        echo "showToc: ${SHOW_TOC}"
        echo "status: ${STATUS}"
        if [[ "$STANDALONE" == "true" ]]; then
            echo "standalone: true"
        fi
        echo "---"
        echo ""
    } > "$POST_PATH"
    echo "  ✓ Created $POST_PATH"
else
    echo "  ⚠ Already exists: $POST_PATH"
fi

# ── Create asset directory and references.bib (unless --no-dir) ────────────
BIB_PATH="${ASSET_DIR}/references.bib"
if [[ "$NO_DIR" == "true" ]]; then
    echo "  ℹ Skipped asset directory and references.bib (--no-dir)"
else
    mkdir -p "$ASSET_DIR"

    if [[ ! -f "$BIB_PATH" ]]; then
        write_bib_template "$BIB_PATH"
        echo "  ✓ Created $BIB_PATH"
    else
        echo "  ⚠ Already exists: $BIB_PATH"
    fi
fi

# ── Summary ─────────────────────────────────────────────────────────────────
echo ""
echo "Next steps:"
echo "  1. Edit $POST_PATH"
if [[ "$NO_DIR" != "true" ]]; then
    echo "  2. Place images in ${ASSET_DIR}/"
    echo "  3. Add BibTeX entries to $BIB_PATH if needed"
fi
echo "  4. Commit changes:"
if [[ "$SHARE" == "true" ]]; then
    echo "     cd \$(git rev-parse --show-toplevel) && git add $SHARE_DIR && git commit -m \"add $FILENAME\" && git push"
else
    echo "     cd $BLOG_DIR && git add . && git commit -m \"add $FILENAME\" && git push"
    echo "     cd \$(git rev-parse --show-toplevel) && git add $BLOG_DIR && git commit -m \"update blog submodule\""
fi
