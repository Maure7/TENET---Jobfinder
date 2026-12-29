import { suggest } from "@/lib/companies";
import { body, fail, guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body<{ region: string; count?: number }>(req);
  try {
    return ok({ added: await suggest(b.region, Math.min(b.count ?? 10, 20)) });
  } catch (e) {
    return fail(e);
  }
}
