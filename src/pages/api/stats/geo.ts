import type { APIRoute } from "astro";
import { getGeoDistribution } from "../../../lib/stats";
import { verifyRequest } from "../../../lib/auth";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  if (!verifyRequest(request)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  const data = await getGeoDistribution();
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=600",
    },
  });
};
