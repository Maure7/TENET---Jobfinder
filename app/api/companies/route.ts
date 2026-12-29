import { listCompanies, regions } from "@/lib/companies";
import { follow } from "@/lib/companies/follow";
import { triggerRun } from "@/lib/pipeline/scheduler";
import { body, fail, guard, ok } from "@/lib/http";

export async function GET() {
  return ok({ companies: listCompanies(), regions: regions() });
}

/** Seguir uma empresa: { name, link? }. Achando a página de vagas, já busca as vagas dela. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const b = await body<{ name?: string; link?: string }>(req);
  try {
    const r = await follow(b.name ?? "", b.link ?? "");
    return ok({ ...r, run: r.found ? triggerRun({ companies: [r.company.id] }) : null });
  } catch (e) {
    return fail(e);
  }
}
