import { isTrackingEnabled, requireDb } from "./db";
import { getCSTDate } from "./utils";

export interface StatsSummary {
  total_pv: number;
  total_uv: number;
  today_pv: number;
  today_uv: number;
  tracking: "enabled" | "disabled";
}

export async function getSummary(): Promise<StatsSummary> {
  if (!(await isTrackingEnabled())) {
    return { total_pv: 0, total_uv: 0, today_pv: 0, today_uv: 0, tracking: "disabled" };
  }
  const db = requireDb();
  const today = getCSTDate();

  const totalResult = await db.execute({
    sql: `SELECT COUNT(*) as pv, COUNT(DISTINCT ip_hash) as uv FROM visits WHERE is_bot = 0`,
    args: [],
  });
  const todayResult = await db.execute({
    sql: `SELECT COUNT(*) as pv, COUNT(DISTINCT ip_hash) as uv FROM visits WHERE is_bot = 0 AND substr(created_at, 1, 10) = ?`,
    args: [today],
  });

  function col(result: any, field: string): number {
    return Number(result.rows[0]?.[field] ?? 0);
  }

  return {
    total_pv: col(totalResult, "pv"),
    total_uv: col(totalResult, "uv"),
    today_pv: col(todayResult, "pv"),
    today_uv: col(todayResult, "uv"),
    tracking: "enabled",
  };
}

export interface TimelinePoint {
  date: string;
  pv: number;
  uv: number;
}

export async function getTimeline(days: number): Promise<TimelinePoint[]> {
  if (!(await isTrackingEnabled())) return [];
  const db = requireDb();

  if (days === 1) {
    // Hourly resolution for 24h view (CST-aware: datetime('now', '+8 hours') for UTC→CST)
    const result = await db.execute({
      sql: `SELECT strftime('%Y-%m-%d %H:00', created_at) as date, COUNT(*) as pv, COUNT(DISTINCT ip_hash) as uv
            FROM visits WHERE is_bot = 0 AND created_at >= datetime('now', '+8 hours', '-1 days')
            GROUP BY strftime('%Y-%m-%d %H', created_at) ORDER BY date ASC`,
      args: [],
    });
    return result.rows.map((row: any) => ({
      date: row.date as string,
      pv: Number(row.pv),
      uv: Number(row.uv),
    }));
  }

  // Daily resolution for multi-day view
  const result = await db.execute({
    sql: `SELECT date(created_at) as date, COUNT(*) as pv, COUNT(DISTINCT ip_hash) as uv
          FROM visits WHERE is_bot = 0 AND created_at >= datetime('now', '+8 hours', ? || ' days')
          GROUP BY date(created_at) ORDER BY date ASC`,
    args: [`-${days}`],
  });
  return result.rows.map((row: any) => ({
    date: row.date as string,
    pv: Number(row.pv),
    uv: Number(row.uv),
  }));
}

export interface GeoPoint {
  country: string;
  city: string;
  count: number;
}

export async function getGeoDistribution(): Promise<GeoPoint[]> {
  if (!(await isTrackingEnabled())) return [];
  const db = requireDb();
  const result = await db.execute({
    sql: `SELECT country, city, COUNT(DISTINCT ip_hash) as count
          FROM visits WHERE is_bot = 0 AND country != ''
          GROUP BY country, city ORDER BY count DESC LIMIT 50`,
    args: [],
  });
  return result.rows.map((row: any) => ({
    country: row.country as string,
    city: row.city as string,
    count: Number(row.count),
  }));
}

export interface PageRank {
  path: string;
  pv: number;
}

export async function getPageRanks(): Promise<PageRank[]> {
  if (!(await isTrackingEnabled())) return [];
  const db = requireDb();
  const result = await db.execute({
    sql: `SELECT path, COUNT(*) as pv FROM visits WHERE is_bot = 0
          GROUP BY path ORDER BY pv DESC LIMIT 20`,
    args: [],
  });
  return result.rows.map((row: any) => ({
    path: row.path as string,
    pv: Number(row.pv),
  }));
}

export interface RealtimeEntry {
  ip: string;
  path: string;
  country: string;
  city: string;
  created_at: string;
}

export interface RealtimePage {
  entries: RealtimeEntry[];
  total: number;
  page: number;
  totalPages: number;
}

export async function getRealtimePage(page: number, limit: number): Promise<RealtimePage> {
  if (!(await isTrackingEnabled())) return { entries: [], total: 0, page: 1, totalPages: 0 };
  const db = requireDb();

  const countResult = await db.execute({
    sql: `SELECT COUNT(*) as total FROM visits WHERE is_bot = 0`,
    args: [],
  });
  const total = Number(countResult.rows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const offset = (safePage - 1) * limit;

  const result = await db.execute({
    sql: `SELECT ip, path, country, city, created_at FROM visits WHERE is_bot = 0
          ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    args: [limit, offset],
  });
  const entries = result.rows.map((row: any) => ({
    ip: row.ip as string,
    path: row.path as string,
    country: row.country as string,
    city: row.city as string,
    created_at: row.created_at as string,
  }));

  return { entries, total, page: safePage, totalPages };
}
