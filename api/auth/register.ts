import { handleRegister } from "../../src/server/handlers";

export async function POST(request: Request) {
  return handleRegister(request);
}
