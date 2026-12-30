import { sql } from "./db";
import { HttpError } from "./http";
import { hashPassword, verifyPassword } from "./password";
import {
  ADMIN_USERNAME,
  isReservedUsername,
  normalizeUsername,
  validatePassword,
  validateUsername,
} from "./validate";

export type AccountRole = "admin" | "user";

export type AccountRow = {
  username: string;
  username_lower: string;
  role: AccountRole;
  password_salt: string;
  password_hash: string;
  created_at: Date | string;
};

export type AccountSummary = {
  username: string;
  role: AccountRole;
  createdAt: number;
  projectCount: number;
};

function createdAtMs(value: Date | string): number {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export async function isAdminReady(): Promise<boolean> {
  const rows = await sql<{ username: string }>("select username from accounts where role = 'admin' limit 1");
  return rows.length > 0;
}

export async function findAccount(username: string): Promise<AccountRow | null> {
  const rows = await sql<AccountRow>(
    "select username, username_lower, role, password_salt, password_hash, created_at from accounts where username_lower = $1",
    [normalizeUsername(username).toLowerCase()],
  );
  return rows[0] ?? null;
}

export async function listAccounts(): Promise<AccountSummary[]> {
  const rows = await sql<{
    username: string;
    role: AccountRole;
    created_at: Date | string;
    project_count: number | string | null;
  }>(
    `select accounts.username, accounts.role, accounts.created_at,
            coalesce(jsonb_array_length(user_studio.payload -> 'projects'), 0) as project_count
     from accounts
     left join user_studio on user_studio.username = accounts.username
     order by case when accounts.role = 'admin' then 0 else 1 end, accounts.created_at asc`,
  );
  return rows.map((row) => ({
    username: row.username,
    role: row.role,
    createdAt: createdAtMs(row.created_at),
    projectCount: Number(row.project_count) || 0,
  }));
}

async function insertAccount(username: string, password: string, role: AccountRole): Promise<AccountRow> {
  const passwordError = validatePassword(password);
  if (passwordError) throw new HttpError(passwordError, 400);
  const { salt, hash } = await hashPassword(password);
  const display = role === "admin" ? ADMIN_USERNAME : normalizeUsername(username);
  try {
    const rows = await sql<AccountRow>(
      `insert into accounts (username, username_lower, role, password_salt, password_hash)
       values ($1, $2, $3, $4, $5)
       returning username, username_lower, role, password_salt, password_hash, created_at`,
      [display, display.toLowerCase(), role, salt, hash],
    );
    const created = rows[0];
    if (!created) throw new HttpError("账号创建失败", 500);
    return created;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const message = error instanceof Error ? error.message : "";
    if (message.includes("accounts_single_admin") || message.includes("accounts_username_lower") || message.includes("accounts_pkey") || message.includes("duplicate")) {
      throw new HttpError(role === "admin" ? "管理员账号已激活" : "该账号已存在", 409);
    }
    throw error;
  }
}

export async function registerUser(username: string, password: string): Promise<AccountRow> {
  const nameError = validateUsername(username);
  if (nameError) throw new HttpError(nameError, 400);
  if (isReservedUsername(username)) throw new HttpError("该账号已保留，不能注册", 409);
  if (await findAccount(username)) throw new HttpError("该账号已存在", 409);
  return insertAccount(username, password, "user");
}

export async function activateAdmin(password: string): Promise<AccountRow> {
  const passwordError = validatePassword(password);
  if (passwordError) throw new HttpError(passwordError, 400);
  if (await isAdminReady()) throw new HttpError("管理员账号已激活", 409);
  return insertAccount(ADMIN_USERNAME, password, "admin");
}

export async function verifyLogin(username: string, password: string, adminOnly: boolean): Promise<AccountRow> {
  const passwordError = validatePassword(password);
  if (passwordError) throw new HttpError(passwordError, 400);
  if (adminOnly && !isReservedUsername(username)) throw new HttpError("请使用管理员账号登录", 400);
  if (isReservedUsername(username) && !(await isAdminReady())) {
    throw new HttpError("管理员尚未激活", 409);
  }
  const account = await findAccount(username);
  if (!account) throw new HttpError("账号不存在", 401);
  if (adminOnly && account.role !== "admin") throw new HttpError("请使用管理员账号登录", 403);
  const matches = await verifyPassword(password, account.password_salt, account.password_hash);
  if (!matches) throw new HttpError("密码不正确", 401);
  return account;
}

export async function deleteUserAccount(username: string): Promise<void> {
  const account = await findAccount(username);
  if (!account) throw new HttpError("账号不存在", 404);
  if (account.role === "admin" || isReservedUsername(account.username)) {
    throw new HttpError("不能删除管理员账号", 403);
  }
  await sql("delete from accounts where username = $1 and role = 'user'", [account.username]);
}
