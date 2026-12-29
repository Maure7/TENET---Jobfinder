import { followedWithJobs } from "@/lib/companies/follow";
import { getSettings } from "@/lib/settings";
import { triggerRun } from "@/lib/pipeline/scheduler";
import { guard, ok } from "@/lib/http";

export async function GET() {
  return ok({ companies: followedWithJobs(), threshold: getSettings().scoreThreshold });
}

/** Busca agora as vagas de todas as empresas seguidas. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  return ok(triggerRun({ companies: "todas" }));
}
