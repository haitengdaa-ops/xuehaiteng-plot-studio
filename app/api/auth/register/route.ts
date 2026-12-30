import { handleRegister } from "../../../../src/server/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleRegister(request);
}
