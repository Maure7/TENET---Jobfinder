import { compare, comparison } from "@/lib/ai/compare";
import { geminiStatus, locksOk, resumeGemini } from "@/lib/ai/gemini";
import { guard, fail, ok } from "@/lib/http";

export async function GET(req: Request) {
  return guard(req) ?? ok({ ...(await geminiStatus()), locks: locksOk(), compare: comparison() });
}

/** Compara o Gemini com o que o Claude já fez em 5 vagas. Roda em segundo plano. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  resumeGemini();
  if ((await geminiStatus()).state !== "pronto") return fail("O Gemini ainda não está conectado.");
  compare().catch((e) => console.error("[tenet] comparação falhou", e));
  return ok({ started: true });
}
