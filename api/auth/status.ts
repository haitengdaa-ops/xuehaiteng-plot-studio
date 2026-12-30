import { handleStatus } from "../../src/server/handlers";

export async function GET(request: Request) {
  return handleStatus(request);
}
