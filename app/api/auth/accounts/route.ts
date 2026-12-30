import { handleAccounts } from "../../../../src/server/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleAccounts(request);
}

export async function DELETE(request: Request) {
  return handleAccounts(request);
}
