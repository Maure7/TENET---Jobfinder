import { practice, prepareInterview } from "@/lib/interview";
import { body, fail, guard, ok } from "@/lib/http";

/** Sem pergunta: gera a preparação. Com { question, answer }: corrige a resposta. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  const id = Number((await params).id);
  const b = await body<{ question?: string; answer?: string }>(req);
  try {
    return ok({ interview: b.question ? await practice(id, b.question, b.answer ?? "") : await prepareInterview(id) });
  } catch (e) {
    return fail(e);
  }
}
