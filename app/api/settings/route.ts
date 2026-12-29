import { getSettings, updateSettings, type Settings } from "@/lib/settings";
import { body, guard, ok } from "@/lib/http";

export async function GET() {
  return ok(getSettings());
}

export async function PATCH(req: Request) {
  return guard(req) ?? ok(updateSettings(await body<Partial<Settings>>(req)));
}
