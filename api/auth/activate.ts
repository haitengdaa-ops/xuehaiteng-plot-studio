import { handleActivate } from "../../src/server/handlers";

export async function POST(request: Request) {
  return handleActivate(request);
}
