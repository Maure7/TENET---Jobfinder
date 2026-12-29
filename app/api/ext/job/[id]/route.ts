import { getJob } from "@/lib/db/repo";
import { fail, guard, ok } from "@/lib/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  const j = getJob(Number((await params).id));
  if (!j) return fail("não encontrada", 404);
  return ok({ id: j.id, title: j.title, company: j.company, salaryAsk: j.salaryAsk ? JSON.parse(j.salaryAsk).text : null });
}
