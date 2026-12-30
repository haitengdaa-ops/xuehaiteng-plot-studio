import { handleFont } from "../../src/server/handlers";

export async function GET(request: Request) {
  return handleFont(request);
}

export async function PUT(request: Request) {
  return handleFont(request);
}

export async function DELETE(request: Request) {
  return handleFont(request);
}
