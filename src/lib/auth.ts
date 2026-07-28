import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  deleteExpiredSessions,
  deleteSession,
  findValidSession,
  insertSession,
} from "@/db/user-repo";

/** Name of the httpOnly cookie holding the opaque session id. */
export const SESSION_COOKIE = "huischeck_session";

/** How long a session (and its cookie) lives. */
const SESSION_DAYS = 30;

/** scrypt derived-key length, in bytes. */
const SCRYPT_KEYLEN = 64;

/** The authenticated identity for the current request. */
export interface AuthUser {
  id: number;
  username: string;
}

/**
 * Hash a password with scrypt (a Node built-in — no external dependency).
 * Stored form: `<saltHex>:<derivedKeyHex>`, with a fresh random salt.
 *
 * NOTE: scripts/add-user.mjs reimplements this — keep the two in sync.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const dk = scryptSync(password, salt, SCRYPT_KEYLEN);
  return `${salt.toString("hex")}:${dk.toString("hex")}`;
}

/** Constant-time check of a password against a stored `salt:hash` string. */
export function verifyPassword(password: string, stored: string): boolean {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;

  const expected = Buffer.from(hashHex, "hex");
  if (expected.length === 0) return false;

  const actual = scryptSync(
    password,
    Buffer.from(saltHex, "hex"),
    expected.length,
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Create a session for `userId`, persist it, and set the session cookie.
 * Call only from a route handler — cookie writes are not allowed in render.
 */
export async function startSession(userId: number): Promise<void> {
  deleteExpiredSessions();
  const id = randomBytes(32).toString("hex");
  insertSession(id, userId, `+${SESSION_DAYS} days`);

  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

/** Destroy the current session — DB row and cookie. Route-handler only. */
export async function endSession(): Promise<void> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) deleteSession(id);
  jar.delete(SESSION_COOKIE);
}

/** The authenticated user for the current request, or null. */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;

  const found = findValidSession(id);
  if (!found) return null;
  return { id: found.user.id, username: found.user.username };
}

/** True when the request carries a valid session. */
export async function isAuthenticated(): Promise<boolean> {
  return (await getCurrentUser()) !== null;
}

/**
 * For server components / pages: return the user, or redirect to /login.
 * `redirect()` throws, so nothing after the call runs unauthenticated.
 */
export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
