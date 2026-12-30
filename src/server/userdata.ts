import { sql } from "./db";
import { HttpError } from "./http";

export type StudioPayload = {
  projects: unknown[];
  palettes: unknown[];
  current: unknown;
};

export type FontDefault = {
  fontFamily: string;
  fontSize: number;
};

const EMPTY_STUDIO: StudioPayload = { projects: [], palettes: [], current: null };

function clampFontSize(size: number): number {
  return Math.min(22, Math.max(9, Math.round(size)));
}

export function parseStudioPayload(value: unknown): StudioPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError("工作台数据格式不正确", 400);
  }
  const record = value as Record<string, unknown>;
  const projects = Array.isArray(record.projects) ? record.projects.slice(0, 12) : [];
  const palettes = Array.isArray(record.palettes) ? record.palettes.slice(0, 40) : [];
  const current = record.current && typeof record.current === "object" ? record.current : null;
  const payload = { projects, palettes, current };
  if (JSON.stringify(payload).length > 1_200_000) throw new HttpError("工作台数据过大", 413);
  return payload;
}

export function parseFontDefault(value: unknown): FontDefault {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError("字体设置格式不正确", 400);
  }
  const record = value as Record<string, unknown>;
  const fontFamily = typeof record.fontFamily === "string" ? record.fontFamily.trim() : "";
  const fontSize = typeof record.fontSize === "number" ? record.fontSize : Number(record.fontSize);
  if (!fontFamily || fontFamily.length > 180 || !Number.isFinite(fontSize)) {
    throw new HttpError("字体设置格式不正确", 400);
  }
  return { fontFamily, fontSize: clampFontSize(fontSize) };
}

export async function readStudio(username: string): Promise<StudioPayload> {
  const rows = await sql<{ payload: StudioPayload }>("select payload from user_studio where username = $1", [username]);
  const payload = rows[0]?.payload;
  if (!payload || typeof payload !== "object") return EMPTY_STUDIO;
  return {
    projects: Array.isArray(payload.projects) ? payload.projects : [],
    palettes: Array.isArray(payload.palettes) ? payload.palettes : [],
    current: payload.current ?? null,
  };
}

export async function writeStudio(username: string, payload: StudioPayload): Promise<void> {
  await sql(
    `insert into user_studio (username, payload, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (username) do update set payload = excluded.payload, updated_at = now()`,
    [username, JSON.stringify(payload)],
  );
}

export async function studioIsEmpty(username: string): Promise<boolean> {
  const studio = await readStudio(username);
  return !studio.current && studio.projects.length === 0 && studio.palettes.length === 0;
}

export async function readFont(username: string): Promise<FontDefault | null> {
  const rows = await sql<{ font_family: string; font_size: number }>(
    "select font_family, font_size from user_fonts where username = $1",
    [username],
  );
  const row = rows[0];
  if (!row) return null;
  return { fontFamily: row.font_family, fontSize: clampFontSize(Number(row.font_size)) };
}

export async function writeFont(username: string, value: FontDefault): Promise<void> {
  await sql(
    `insert into user_fonts (username, font_family, font_size, updated_at)
     values ($1, $2, $3, now())
     on conflict (username) do update set font_family = excluded.font_family, font_size = excluded.font_size, updated_at = now()`,
    [username, value.fontFamily, value.fontSize],
  );
}

export async function clearFont(username: string): Promise<void> {
  await sql("delete from user_fonts where username = $1", [username]);
}
