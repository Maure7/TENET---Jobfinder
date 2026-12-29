import { learnAnswer } from "@/lib/forms/answer";
import type { FormField } from "@/lib/forms/mapper";
import { body, fail, guard, ok } from "@/lib/http";

/** O usuário escreveu ou corrigiu uma resposta no formulário. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body<{ field: FormField; value: string }>(req);
  if (!b.field?.label || typeof b.value !== "string") return fail("campo inválido", 400);
  try {
    return ok({ saved: learnAnswer(b.field, b.value) });
  } catch (e) {
    return fail(e);
  }
}
