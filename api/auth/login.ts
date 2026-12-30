import { handleLogin } from "../../src/server/handlers";

export async function POST(request: Request) {
  return handleLogin(request);
}
