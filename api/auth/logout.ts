import { handleLogout } from "../../src/server/handlers";

export async function POST(request: Request) {
  return handleLogout(request);
}
