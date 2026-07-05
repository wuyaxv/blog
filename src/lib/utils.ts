export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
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
