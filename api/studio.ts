import { handleStudio } from "../src/server/handlers";

export async function GET(request: Request) {
  return handleStudio(request);
}

export async function PUT(request: Request) {
  return handleStudio(request);
}
