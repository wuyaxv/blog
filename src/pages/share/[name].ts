import { readFileSync } from "node:fs";
import type { APIRoute } from "astro";
import { getShareManifest, contentHeaders } from "../../lib/share";

// Attachments are allowlisted at build time in both static and SSR builds.
// Without this, SSR skips getStaticPaths and props.absPath is unavailable.
export const prerender = true;

// Serves referenced common files from src/content/blog/<name> or
// src/content/blog/share/<name> at /share/<name>. Only allowlisted files get
// a route — anything else (unreferenced files, traversal attempts, files owned
// by draft posts) has no path and 404s.
export function getStaticPaths() {
  return getShareManifest().rootFiles.map((f) => ({
    params: { name: f.name },
    props: { absPath: f.absPath, name: f.name },
  }));
}

export const GET: APIRoute = ({ props }) => {
  return new Response(new Uint8Array(readFileSync(props.absPath)), {
    headers: contentHeaders(props.name),
  });
};
