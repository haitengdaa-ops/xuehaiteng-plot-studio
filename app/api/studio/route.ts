import { handleStudio } from "../../../src/server/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleStudio(request);
}

export async function PUT(request: Request) {
  return handleStudio(request);
}
