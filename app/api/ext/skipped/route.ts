import { getJob, setStatus } from "@/lib/db/repo";
import { body, guard, ok } from "@/lib/http";

/** Pulada no envio em sequência: volta a ficar pronta, para outro dia. */
export async function POST(req: Request) {
  const g = guard(req);
  if (g) return g;
  const { jobId } = await body<{ jobId: number }>(req);
  if (getJob(jobId)?.status === "aberta") setStatus(jobId, "pronta", "pulada no envio em sequência");
  return ok({ ok: true });
}
