export const ADMIN_USERNAME = "xht1204";

export function normalizeUsername(username: string): string {
  return username.trim();
}

export function isReservedUsername(username: string): boolean {
  return normalizeUsername(username).toLowerCase() === ADMIN_USERNAME;
}

export function validateUsername(username: string): string | null {
  const value = normalizeUsername(username);
  if (!value) return "请输入账号";
  if (value.length < 3 || value.length > 24) return "账号长度需为 3–24 个字符";
  if (/\s/.test(value)) return "账号不能包含空格";
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return "请输入密码";
  if (password.length < 6) return "密码至少 6 位";
  if (password.length > 128) return "密码过长";
  return null;
}
