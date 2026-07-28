#!/usr/bin/env node
// Create or update a huischeck login account.
//
// Credentials live in SQLite — never in env or a config file. Run this on
// the machine where the database lives.
//
//   node scripts/add-user.mjs <username>             # prompts for the password (hidden)
//   node scripts/add-user.mjs <username> <password>  # inline (ends up in shell history — avoid)
//
// The database location follows HUISCHECK_DATA_DIR, exactly like the app.
// If better-sqlite3 was built against a different node, use the wrapper —
// better-sqlite3 is built for and points at the deployed data dir:
//
//   bash scripts/add-user.sh <username>
//
// Running it for a username that already exists RESETS that account's password.

import { randomBytes, scryptSync } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createInterface } from "node:readline";

const require = createRequire(import.meta.url);

// Password hashing — MUST stay in sync with hashPassword() in src/lib/auth.ts.
function hashPassword(password) {
  const salt = randomBytes(16);
  const dk = scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${dk.toString("hex")}`;
}

// Where the SQLite DB lives — same resolution as src/lib/paths.ts.
function dataDir() {
  const override = process.env.HUISCHECK_DATA_DIR?.trim();
  return override && override.length > 0
    ? override
    : join(process.cwd(), "data");
}

// Read a line from the terminal without echoing what is typed.
function promptHidden(query) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl._writeToOutput = (str) => {
      if (!rl.__muted) rl.output.write(str);
    };
    rl.question(query, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    rl.__muted = true;
  });
}

async function main() {
  const username = (process.argv[2] ?? "").trim();
  if (!username) {
    console.error("Usage: node scripts/add-user.mjs <username> [password]");
    process.exit(1);
  }

  let password = process.argv[3];
  if (password === undefined) {
    password = await promptHidden(`Password for "${username}": `);
  }
  if (!password || password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const dbPath = join(dataDir(), "huischeck.db");
  const Database = require("better-sqlite3");
  let db;
  try {
    db = new Database(dbPath, { fileMustExist: true });
  } catch {
    console.error(`Cannot open the database at: ${dbPath}`);
    console.error("Set HUISCHECK_DATA_DIR to the deployment's data dir, e.g.:");
    console.error(
      "  HUISCHECK_DATA_DIR=~/.huischeck node scripts/add-user.mjs <username>",
    );
    process.exit(1);
  }

  const hasUsersTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
    .get();
  if (!hasUsersTable) {
    console.error("The 'users' table does not exist yet.");
    console.error(
      "Start the huischeck service once so it runs DB migrations, then retry.",
    );
    process.exit(1);
  }

  const existing = db
    .prepare("SELECT id FROM users WHERE username = ?")
    .get(username);
  db.prepare(
    `INSERT INTO users (username, password_hash) VALUES (?, ?)
       ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash`,
  ).run(username, hashPassword(password));
  db.close();

  console.log(
    existing
      ? `Password reset for existing user "${username}".`
      : `Created user "${username}".`,
  );
  console.log(`Database: ${dbPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
