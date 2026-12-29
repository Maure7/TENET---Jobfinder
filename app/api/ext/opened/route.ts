import { getJob, setStatus } from "@/lib/db/repo";
import { body, guard, ok } from "@/lib/http";

export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const { jobId } = await body<{ jobId: number }>(req);
  const j = getJob(jobId);
  if (j && j.status === "pronta") setStatus(jobId, "aberta", "aberta no Chrome pela extensão");
  return ok({ ok: true });
}
