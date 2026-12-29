import { getJob, JOB_STATUSES, listEvents, setStatus, type JobStatus } from "@/lib/db/repo";
import { reprepare } from "@/lib/pipeline/run";
import { boostResume, refreshInsights } from "@/lib/pipeline/prepare";
import { body, fail, guard, ok } from "@/lib/http";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const job = getJob(id);
  if (!job) return fail("vaga não encontrada", 404);
  return ok({ job, events: listEvents(id) });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  const id = Number((await params).id);
  const b = await body<{ status?: JobStatus; action?: string; items?: string[]; saveToProfile?: boolean }>(req);
  try {
    if (b.action === "insights") {
      const job = getJob(id);
      if (!job) return fail("vaga não encontrada", 404);
      const r = await refreshInsights(job);
      if (!r.ok) return fail(r.error);
    } else if (b.action === "boost") {
      const r = await boostResume(id, b.items ?? [], !!b.saveToProfile);
      if (!r.ok) return fail(r.error);
    } else if (b.action === "reprepare") {
      const r = await reprepare(id);
      if (!r.ok) return fail(r.error);
    } else if (b.status && (JOB_STATUSES as readonly string[]).includes(b.status)) {
      setStatus(id, b.status, "manual (painel)");
    }
    return ok({ job: getJob(id) });
  } catch (e) {
    return fail(e);
  }
}
