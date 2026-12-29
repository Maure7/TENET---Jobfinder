import { getJob, setStatus } from "@/lib/db/repo";
import { body, guard, ok } from "@/lib/http";

/** A extensão abriu a vaga e a página diz que ela não existe mais: sai da fila. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const { jobId } = await body<{ jobId: number }>(req);
  const j = getJob(jobId);
  if (j && ["pronta", "aberta"].includes(j.status)) setStatus(jobId, "arquivada", "vaga encerrada (página não existe mais)");
  return ok({ ok: true });
}
