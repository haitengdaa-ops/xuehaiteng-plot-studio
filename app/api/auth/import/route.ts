import { handleImport } from "../../../../src/server/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleImport(request);
}
