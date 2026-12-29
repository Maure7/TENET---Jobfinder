import { getJob, setStatus } from "@/lib/db/repo";
import { body, guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const { jobId, url } = await body<{ jobId: number; url?: string }>(req);
  const j = getJob(jobId);
  if (j && ["pronta", "aberta", "preparar", "avaliar"].includes(j.status)) setStatus(jobId, "aplicada", url ? `enviada em ${url}` : "enviada");
  return ok({ ok: true });
}
