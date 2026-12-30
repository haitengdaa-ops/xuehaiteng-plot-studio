import { sql } from "./db";
import { HttpError } from "./http";

const WINDOW_MS = 15 * 60 * 1000;

export async function enforceRateLimit(bucket: string, limit: number): Promise<void> {
  const now = new Date();
  const rows = await sql<{ hits: number; window_start: Date | string }>(
    "select hits, window_start from auth_rate_limits where bucket = $1",
    [bucket],
  );
  const current = rows[0];
  const windowStart = current ? new Date(current.window_start).getTime() : 0;
  if (!current || now.getTime() - windowStart >= WINDOW_MS) {
    await sql(
      `insert into auth_rate_limits (bucket, window_start, hits)
       values ($1, $2, 1)
       on conflict (bucket) do update set window_start = excluded.window_start, hits = 1`,
      [bucket, now.toISOString()],
    );
    return;
  }
  if (current.hits >= limit) {
    throw new HttpError("尝试次数过多，请稍后再试", 429);
  }
  await sql("update auth_rate_limits set hits = hits + 1 where bucket = $1", [bucket]);
}
