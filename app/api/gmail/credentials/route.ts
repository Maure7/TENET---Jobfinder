import { saveCredentials } from "@/lib/gmail/auth";
import { fail, guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  try {
    saveCredentials(await req.text());
    return ok({ saved: true });
  } catch (e) {
    return fail(e);
  }
}
