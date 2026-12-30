import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
import { readSessionToken, sessionMaxAgeSeconds } from "./http";
import type { AccountRole } from "./accounts";

export type SessionUser = {
  username: string;
  role: AccountRole;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(username: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + sessionMaxAgeSeconds() * 1000).toISOString();
  await sql("delete from sessions where expires_at <= now()");
  await sql("insert into sessions (token_hash, username, expires_at) values ($1, $2, $3)", [
    hashToken(token),
    username,
    expires,
  ]);
  return token;
}

export async function destroySession(token: string | null): Promise<void> {
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function readSessionUser(request: Request): Promise<SessionUser | null> {
  const token = readSessionToken(request);
  if (!token) return null;
  const rows = await sql<{ username: string; role: AccountRole }>(
    `select accounts.username, accounts.role
     from sessions
     join accounts on accounts.username = sessions.username
     where sessions.token_hash = $1 and sessions.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function requireUser(request: Request): Promise<SessionUser> {
  const user = await readSessionUser(request);
  if (!user) {
    const error = new Error("请先登录");
    (error as Error & { status: number }).status = 401;
    throw error;
  }
  return user;
}

export async function requireAdmin(request: Request): Promise<SessionUser> {
  const user = await requireUser(request);
  if (user.role !== "admin") {
    const error = new Error("只有管理员可以执行此操作");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  return user;
}
