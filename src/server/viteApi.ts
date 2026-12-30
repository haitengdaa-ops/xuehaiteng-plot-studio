import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import {
  handleAccounts,
  handleActivate,
  handleFont,
  handleImport,
  handleLogin,
  handleLogout,
  handleRegister,
  handleStatus,
  handleStudio,
} from "./handlers.ts";

type Handler = (request: Request) => Promise<Response>;

const routes: Record<string, Partial<Record<string, Handler>>> = {
  "/api/auth/status": { GET: handleStatus },
  "/api/auth/register": { POST: handleRegister },
  "/api/auth/login": { POST: handleLogin },
  "/api/auth/activate": { POST: handleActivate },
  "/api/auth/logout": { POST: handleLogout },
  "/api/auth/accounts": { GET: handleAccounts, DELETE: handleAccounts },
  "/api/auth/import": { POST: handleImport },
  "/api/studio": { GET: handleStudio, PUT: handleStudio },
  "/api/settings/font": { GET: handleFont, PUT: handleFont, DELETE: handleFont },
};

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? "127.0.0.1";
  const url = new URL(req.url ?? "/", `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const method = req.method ?? "GET";
  const raw = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
  const body = raw ? new Uint8Array(raw) : undefined;
  return new Request(url, { method, headers, body });
}

async function writeResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  const cookies = response.headers.getSetCookie?.() ?? [];
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (cookies.length > 0) res.setHeader("set-cookie", cookies);
  else {
    const cookie = response.headers.get("set-cookie");
    if (cookie) res.setHeader("set-cookie", cookie);
  }
  res.end(Buffer.from(await response.arrayBuffer()));
}

function attach(middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) {
  middlewares.use((req, res, next) => {
    const path = (req.url ?? "").split("?")[0] ?? "";
    if (!path.startsWith("/api/")) {
      next();
      return;
    }
    void (async () => {
      const route = routes[path];
      const method = (req.method ?? "GET").toUpperCase();
      const handler = route?.[method];
      if (!handler) {
        res.statusCode = route ? 405 : 404;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: route ? "方法不允许" : "接口不存在" }));
        return;
      }
      try {
        await writeResponse(res, await handler(await toRequest(req)));
      } catch {
        res.statusCode = 500;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "服务器暂时不可用" }));
      }
    })();
  });
}

export function studioApiPlugin(): Plugin {
  return {
    name: "studio-api",
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}
