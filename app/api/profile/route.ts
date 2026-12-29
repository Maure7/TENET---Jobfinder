import { loadProfile, saveProfile } from "@/lib/profile";
import { body, fail, guard, ok } from "@/lib/http";

export async function GET(req: Request) {
  return guard(req) ?? ok(loadProfile());
}

export async function PUT(req: Request) {
  const g = guard(req);
  if (g) return g;
  try {
    return ok(saveProfile(await body(req)));
  } catch (e) {
    return fail(e);
  }
}
