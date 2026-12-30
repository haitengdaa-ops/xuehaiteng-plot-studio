import pg from "pg";
import { ACCOUNT_SCHEMA_SQL } from "./schemaSql";

type PGliteInstance = {
  exec(query: string): Promise<unknown>;
  query<T>(query: string, params?: unknown[]): Promise<{ rows: T[] }>;
  transaction<T>(fn: (tx: PGliteInstance) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbPoolUrl?: string;
  dbLocal?: Promise<PGliteInstance>;
  dbSchema?: Promise<void>;
};

function databaseUrl(): string {
  return (process.env.DATABASE_URL ?? "").trim();
}

function publishedHost(): boolean {
  return (process.env.CURSOR_APP_ID ?? "").trim() !== "";
}

function building(): boolean {
  return process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
}

async function migrationFiles(): Promise<{ name: string; sql: string }[]> {
  // The published server bundle may not include migrations/*.sql, so startup applies the embedded copy.
  return [{ name: "001_accounts.sql", sql: ACCOUNT_SCHEMA_SQL }];
}

async function ensurePostgres(url: string): Promise<void> {
  cache.dbSchema ??= applyPostgres(url).catch((error: unknown) => {
    cache.dbSchema = undefined;
    throw error;
  });
  await cache.dbSchema;
}

async function applyPostgres(url: string): Promise<void> {
  const pool = poolFor(url);
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [7272741]);
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set((await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name));
    for (const file of await migrationFiles()) {
      if (done.has(file.name)) continue;
      await client.query("begin");
      try {
        await client.query(file.sql);
        await client.query("insert into schema_migrations (name) values ($1)", [file.name]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock($1)", [7272741]).catch(() => undefined);
    client.release();
  }
}

function poolFor(url: string): pg.Pool {
  if (!cache.dbPool || cache.dbPoolUrl !== url) {
    cache.dbPool = new pg.Pool({ connectionString: url, max: 5 });
    cache.dbPoolUrl = url;
  }
  return cache.dbPool;
}

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const url = databaseUrl();
  if (url !== "") {
    await ensurePostgres(url);
    return (await poolFor(url).query(text, params)).rows as T[];
  }
  if (publishedHost() && !building()) {
    throw new Error("DATABASE_URL is not set");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGliteInstance> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite") as unknown as PGliteInstance;
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name));
    for (const file of (await migrationFiles()).filter((item) => !done.has(item.name))) {
      await db.transaction(async (tx) => {
        await tx.exec(file.sql);
        await tx.query("insert into schema_migrations (name) values ($1)", [file.name]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
