import { isTrackingEnabled, requireDb } from "./db";

interface VisitRecord {
  ip: string;
  ip_hash: string;
  country: string;
  city: string;
  path: string;
  referer: string;
  user_agent: string;
  language: string;
  screen_size: string;
  is_bot: number;
  created_at: string;
}

export async function recordVisit(visit: VisitRecord) {
  if (!(await isTrackingEnabled())) return;
  const db = requireDb();
  await db.execute({
    sql: `INSERT INTO visits (ip, ip_hash, country, city, path, referer, user_agent, language, screen_size, is_bot, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      visit.ip,
      visit.ip_hash,
      visit.country,
      visit.city,
      visit.path,
      visit.referer,
      visit.user_agent,
      visit.language,
      visit.screen_size,
      visit.is_bot,
      visit.created_at,
    ],
  });
}

function getBotPatterns(): RegExp[] {
  return [
    /googlebot/i,
    /bingbot/i,
    /baiduspider/i,
    /yandexbot/i,
    /duckduckbot/i,
    /slurp/i,
    /facebot/i,
    /ia_archiver/i,
    /petalbot/i,
    /bytespider/i,
    /ahrefsbot/i,
    /semrushbot/i,
    /dotbot/i,
    /rogerbot/i,
  ];
}

export function detectBot(userAgent: string): boolean {
  return getBotPatterns().some((pattern) => pattern.test(userAgent));
}
