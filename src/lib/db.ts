import { createClient, type Client } from "@libsql/client";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { tracking } from "../config";

function isEnabled(): boolean {
  return tracking.enabled === true;
}

function hasCredentials(): boolean {
  return !!(import.meta.env.TURSO_DB_URL && import.meta.env.TURSO_AUTH_TOKEN);
}

function loadMigrationFiles(): { name: string; sql: string }[] {
  const dir = resolve(process.cwd(), "db/migrations");
  let files: string[] = [];
  try {
    files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
  } catch {
    return [];
  }
  return files.map((f) => ({
    name: f,
    sql: readFileSync(resolve(dir, f), "utf-8"),
  }));
}

async function runMigrations(db: Client): Promise<void> {
  const migrations = loadMigrationFiles();
  if (migrations.length === 0) return;

  // Create migration tracking table if not exists
  await db.execute(
    "CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY)"
  );

  // Get already-applied migration names
  const applied = await db.execute("SELECT name FROM _migrations");
  const appliedNames = new Set(applied.rows.map((r: any) => r.name as string));

  for (const { name, sql } of migrations) {
    if (appliedNames.has(name)) continue;

    const statements = sql
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Wrap execution + tracking in a transaction so concurrent
    // cold starts cannot both execute the same migration.
    const tx = await db.transaction("write");
    try {
      for (const stmt of statements) {
        await tx.execute(stmt + ";");
      }
      await tx.execute({
        sql: "INSERT INTO _migrations (name) VALUES (?)",
        args: [name],
      });
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      console.error("[tracking] Migration failed:", name, e);
    }
  }
}

let _db: Client | null = null;

async function ensureDb(): Promise<Client | null> {
  if (_db !== null) return _db;

  if (!isEnabled() || !hasCredentials()) {
    return null;
  }

  const client = createClient({
    url: import.meta.env.TURSO_DB_URL,
    authToken: import.meta.env.TURSO_AUTH_TOKEN,
  });

  await runMigrations(client);
  _db = client;
  return _db;
}

export async function isTrackingEnabled(): Promise<boolean> {
  return (await ensureDb()) !== null;
}

export function requireDb(): Client {
  const db = _db;
  if (!db) {
    throw new Error(
      "Visitor tracking is not enabled. Set tracking.enabled: true in config.yaml and configure TURSO_DB_URL / TURSO_AUTH_TOKEN."
    );
  }
  return db;
}
