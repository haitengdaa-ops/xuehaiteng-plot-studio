import {
  activateAdmin,
  deleteUserAccount,
  findAccount,
  isAdminReady,
  listAccounts,
  registerUser,
  verifyLogin,
} from "./accounts";
import {
  HttpError,
  clearSessionCookie,
  clientIp,
  errorResponse,
  json,
  readJson,
  readSessionToken,
  sessionCookie,
  stringField,
} from "./http";
import { enforceRateLimit } from "./rateLimit";
import { createSession, destroySession, readSessionUser, requireAdmin, requireUser } from "./session";
import {
  clearFont,
  parseFontDefault,
  parseStudioPayload,
  readFont,
  readStudio,
  studioIsEmpty,
  writeFont,
  writeStudio,
} from "./userdata";
import { canActivateAdmin, requireAdminActivator } from "./owner";
import { isReservedUsername, normalizeUsername } from "./validate";

function fail(error: unknown): Response {
  if (error instanceof HttpError) return errorResponse(error.message, error.status);
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 0;
  if (status === 401 || status === 403) {
    return errorResponse(error instanceof Error ? error.message : "没有权限", status);
  }
  const message = error instanceof Error ? error.message : "";
  console.error("api error", message || "unknown");
  if (message.includes("DATABASE_URL is not set")) return errorResponse("账号数据库未连接", 503);
  if (/relation .* does not exist|schema_migrations/i.test(message)) return errorResponse("账号数据表尚未就绪", 503);
  return errorResponse("服务器暂时不可用", 500);
}

async function issueSession(username: string, role: "admin" | "user", request: Request): Promise<Response> {
  const token = await createSession(username);
  return json({ user: username, role }, 200, { "set-cookie": sessionCookie(token, request) });
}

export async function handleStatus(request: Request): Promise<Response> {
  try {
    const user = await readSessionUser(request);
    const adminReady = await isAdminReady();
    return json({
      adminReady,
      canActivateAdmin: !adminReady && (await canActivateAdmin(request)),
      user: user?.username ?? null,
      role: user?.role ?? null,
    });
  } catch (error) {
    return fail(error);
  }
}

export async function handleRegister(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const username = stringField(body, "username");
    const password = stringField(body, "password");
    await enforceRateLimit(`register:${clientIp(request)}`, 8);
    const account = await registerUser(username, password);
    return issueSession(account.username, account.role, request);
  } catch (error) {
    return fail(error);
  }
}

export async function handleLogin(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const username = stringField(body, "username");
    const password = stringField(body, "password");
    const adminOnly = body.admin === true;
    await enforceRateLimit(`login:${clientIp(request)}:${normalizeUsername(username).toLowerCase()}`, 10);
    const account = await verifyLogin(username, password, adminOnly);
    return issueSession(account.username, account.role, request);
  } catch (error) {
    return fail(error);
  }
}

export async function handleActivate(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const password = stringField(body, "password");
    await enforceRateLimit(`activate:${clientIp(request)}`, 5);
    await requireAdminActivator(request);
    const account = await activateAdmin(password);
    return issueSession(account.username, account.role, request);
  } catch (error) {
    return fail(error);
  }
}

export async function handleLogout(request: Request): Promise<Response> {
  try {
    await destroySession(readSessionToken(request));
    return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(request) });
  } catch (error) {
    return fail(error);
  }
}

export async function handleAccounts(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
    if (request.method === "GET") return json({ accounts: await listAccounts() });
    if (request.method === "DELETE") {
      const url = new URL(request.url);
      const username = url.searchParams.get("username") ?? "";
      await deleteUserAccount(username);
      return json({ ok: true });
    }
    return errorResponse("方法不允许", 405);
  } catch (error) {
    return fail(error);
  }
}

export async function handleImport(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const username = stringField(body, "username");
    const password = stringField(body, "password");
    await enforceRateLimit(`import:${clientIp(request)}`, 8);
    if (isReservedUsername(username)) {
      throw new HttpError("管理员账号不能从本机导入，请在服务器上重新激活", 409);
    }
    const existing = await findAccount(username);
    const account = existing ? await verifyLogin(username, password, false) : await registerUser(username, password);
    if (body.studio && typeof body.studio === "object" && (await studioIsEmpty(account.username))) {
      await writeStudio(account.username, parseStudioPayload(body.studio));
    }
    if (body.fontDefault && typeof body.fontDefault === "object" && !(await readFont(account.username))) {
      await writeFont(account.username, parseFontDefault(body.fontDefault));
    }
    return issueSession(account.username, account.role, request);
  } catch (error) {
    return fail(error);
  }
}

export async function handleStudio(request: Request): Promise<Response> {
  try {
    const user = await requireUser(request);
    if (request.method === "GET") return json(await readStudio(user.username));
    if (request.method === "PUT") {
      const body = await readJson(request);
      const payload = parseStudioPayload(body);
      await writeStudio(user.username, payload);
      return json({ ok: true });
    }
    return errorResponse("方法不允许", 405);
  } catch (error) {
    return fail(error);
  }
}

export async function handleFont(request: Request): Promise<Response> {
  try {
    const user = await requireUser(request);
    if (request.method === "GET") return json({ fontDefault: await readFont(user.username) });
    if (request.method === "PUT") {
      const body = await readJson(request);
      const value = parseFontDefault(body);
      await writeFont(user.username, value);
      return json({ ok: true, fontDefault: value });
    }
    if (request.method === "DELETE") {
      await clearFont(user.username);
      return json({ ok: true });
    }
    return errorResponse("方法不允许", 405);
  } catch (error) {
    return fail(error);
  }
}
