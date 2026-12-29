import { answerForm } from "@/lib/forms/answer";
import type { FormField } from "@/lib/forms/mapper";
import { body, fail, guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body<{ jobId: number | null; url: string; fields: FormField[]; smart?: { page?: string } }>(req);
  try {
    return ok(await answerForm(b.jobId ?? null, (b.fields ?? []).slice(0, 80), undefined, b.smart ? { page: String(b.smart.page ?? "").slice(0, 4000) } : undefined));
  } catch (e) {
    return fail(e);
  }
}
