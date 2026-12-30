import { getIdentity } from "../../cursor/identity";
import { HttpError } from "./http";

// The published app owner. Activation is limited to this signed-in person.
const OWNER_USER_ID = 531844058;

function publishedHost(): boolean {
  return (process.env.CURSOR_APP_ID ?? "").trim() !== "";
}

export async function canActivateAdmin(request: Request): Promise<boolean> {
  if (!publishedHost()) return true;
  const identity = await getIdentity(request);
  return (
    identity.verified &&
    identity.kind === "person" &&
    identity.stage === "production" &&
    identity.userId === OWNER_USER_ID
  );
}

export async function requireAdminActivator(request: Request): Promise<void> {
  if (await canActivateAdmin(request)) return;
  throw new HttpError("只有应用所有者可以激活管理员", 403);
}
