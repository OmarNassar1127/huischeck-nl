import { getDb } from "@/db";

/** A row of the `users` table (snake_case, as stored). */
export interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
}

/** A row of the `sessions` table. */
export interface SessionRow {
  id: string;
  user_id: number;
  created_at: string;
  expires_at: string;
}

export function findUserByUsername(username: string): UserRow | null {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE username = ?")
    .get(username) as UserRow | undefined;
  return row ?? null;
}

export function findUserById(id: number): UserRow | null {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as UserRow | undefined;
  return row ?? null;
}

/**
 * Persist a new session. `ttl` is a SQLite datetime modifier such as
 * `'+30 days'`; the expiry is computed in SQL so it always matches the
 * format `datetime('now')` produces.
 */
export function insertSession(id: string, userId: number, ttl: string): void {
  getDb()
    .prepare(
      "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, datetime('now', ?))",
    )
    .run(id, userId, ttl);
}

/**
 * Look up a session by id and return it with its user — but only if it has
 * not expired. Expiry is filtered in SQL so an expired session reads as
 * absent (it is swept later by deleteExpiredSessions).
 */
export function findValidSession(
  id: string,
): { session: SessionRow; user: UserRow } | null {
  const session = getDb()
    .prepare("SELECT * FROM sessions WHERE id = ? AND expires_at > datetime('now')")
    .get(id) as SessionRow | undefined;
  if (!session) return null;

  const user = findUserById(session.user_id);
  if (!user) return null;
  return { session, user };
}

export function deleteSession(id: string): void {
  getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
}

/** Housekeeping: drop every session past its expiry. */
export function deleteExpiredSessions(): void {
  getDb()
    .prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')")
    .run();
}
