import Database from "better-sqlite3";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "@/lib/paths";

type DB = Database.Database;

// Migrations ship with the code. Under the Next.js standalone bundle the
// runtime cwd is `.next/standalone/`, so the deploy scripts copy
// `migrations/` in next to `server.js` — `process.cwd()/migrations` resolves
// in both local dev and the deployed bundle.
const MIGRATIONS_DIR = join(process.cwd(), "migrations");

interface GlobalWithDb {
  __huischeckDb?: DB;
}

/** Apply any not-yet-applied .sql files in migrations/, in filename order. */
function applyMigrations(db: DB): void {
  db.exec(
    `CREATE TABLE IF NOT EXISTS _migrations (
       name       TEXT PRIMARY KEY,
       applied_at TEXT NOT NULL DEFAULT (datetime('now'))
     );`,
  );
  const appliedRows = db.prepare("SELECT name FROM _migrations").all() as {
    name: string;
  }[];
  const applied = new Set(appliedRows.map((r) => r.name));

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT INTO _migrations (name) VALUES (?)").run(file);
    });
    run();
  }
}

function openDb(): DB {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true });
  const db = new Database(join(dir, "huischeck.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  applyMigrations(db);
  return db;
}

/**
 * Single shared connection. Cached on globalThis so Next.js dev hot-reload
 * does not open a new handle on every change.
 */
export function getDb(): DB {
  const g = globalThis as typeof globalThis & GlobalWithDb;
  if (!g.__huischeckDb) {
    g.__huischeckDb = openDb();
  }
  return g.__huischeckDb;
}
