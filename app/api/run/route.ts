import { isAbroadFocus } from "@/lib/collectors/abroad";
import { triggerRun } from "@/lib/pipeline/scheduler";
import { body, fail, guard, ok } from "@/lib/http";

/** Sem corpo: ciclo completo. Com { abroad: "dev" | "suporte" | "ambos" }: só vagas remotas no exterior. */
export async function POST(req: Request) {
  const denied = guard(req);
  if (denied) return denied;
  const { abroad } = await body<{ abroad?: unknown }>(req);
  if (abroad !== undefined && !isAbroadFocus(abroad)) return fail("tipo de busca inválido");
  return ok(triggerRun({ abroad }));
}
