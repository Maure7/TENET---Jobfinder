import { disconnect } from "@/lib/gmail/auth";
import { guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  disconnect();
  return ok({ ok: true });
}
