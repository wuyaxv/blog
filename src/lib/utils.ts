export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

/**
 * Sort posts for the index and RSS: dated posts newest-first, undated posts
 * (date is optional) after them, alphabetically by title.
 */
export function comparePosts(
  a: { data: { title: string; date?: Date } },
  b: { data: { title: string; date?: Date } },
): number {
  if (a.data.date && b.data.date) return b.data.date.getTime() - a.data.date.getTime();
  if (a.data.date) return -1;
  if (b.data.date) return 1;
  return a.data.title.localeCompare(b.data.title);
}

export function formatDateISO(date: Date): string {
  return date.toISOString().split("T")[0];
}

/**
 * Returns current datetime in China Standard Time (UTC+8).
 * Format: "2026-05-18 15:30:45" (SQLite-compatible)
 */
export function getCSTNow(): string {
  return new Date()
    .toLocaleString("sv-SE", { timeZone: "Asia/Shanghai", hour12: false })
    .replace("T", " ");
}

/**
 * Returns current date in China Standard Time (UTC+8).
 * Format: "2026-05-18"
 */
export function getCSTDate(): string {
  return getCSTNow().split(" ")[0];
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "");
}
