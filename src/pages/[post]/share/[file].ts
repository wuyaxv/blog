import { readFileSync } from "node:fs";
import type { APIRoute } from "astro";
import { getShareManifest, contentHeaders } from "../../../lib/share";

// Attachments are allowlisted at build time in both static and SSR builds.
// Without this, SSR skips getStaticPaths and props.absPath is unavailable.
export const prerender = true;

// Serves files referenced from post content that live in the post's own asset
// directory (src/content/{blog|share}/<post>/<file>) at /<post>/share/<file>.
// Only allowlisted files get a route — anything else (unreferenced files,
// traversal attempts, files of draft posts) has no path and 404s.
export function getStaticPaths() {
  return getShareManifest().postFiles.map((f) => ({
    params: { post: f.postSlug, file: f.name },
    props: { absPath: f.absPath, name: f.name },
  }));
}

export const GET: APIRoute = ({ props }) => {
  return new Response(new Uint8Array(readFileSync(props.absPath)), {
    headers: contentHeaders(props.name),
  });
};
