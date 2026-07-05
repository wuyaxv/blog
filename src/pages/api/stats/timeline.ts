import type { APIRoute } from "astro";
import { getTimeline } from "../../../lib/stats";
import { verifyRequest } from "../../../lib/auth";

export const prerender = false;

export const GET: APIRoute = async ({ request, url }) => {
  if (!verifyRequest(request)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 7, 1), 365);
  const data = await getTimeline(days);
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300",
    },
  });
};
