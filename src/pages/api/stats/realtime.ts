import type { APIRoute } from "astro";
import { getRealtimePage } from "../../../lib/stats";
import { verifyRequest } from "../../../lib/auth";

export const prerender = false;

export const GET: APIRoute = async ({ request, url }) => {
  if (!verifyRequest(request)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 10, 1), 200);
  const data = await getRealtimePage(page, limit);
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    },
  });
};
