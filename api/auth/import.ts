import { handleImport } from "../../src/server/handlers";

export async function POST(request: Request) {
  return handleImport(request);
}
