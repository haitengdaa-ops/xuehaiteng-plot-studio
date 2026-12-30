import { handleStatus } from "../../../../src/server/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleStatus(request);
}
