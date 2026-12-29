import { commonAnswers } from "@/lib/forms/answer";
import { fail, guard, ok } from "@/lib/http";

/** Respostas prontas para copiar no formulário (página /candidatura). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  try {
    return ok(commonAnswers(Number((await params).id)));
  } catch (e) {
    return fail(e);
  }
}
