import type { NextRequest } from "next/server";
import { listJobs, type Area, type JobStatus } from "@/lib/db/repo";
import { ok } from "@/lib/http";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status")?.split(",").filter(Boolean) as JobStatus[] | undefined;
  const jobs = listJobs({
    status: status?.length ? status : undefined,
    source: sp.get("source") || undefined,
    area: (sp.get("area") as Area) || undefined,
    q: sp.get("q") || undefined,
    limit: Math.min(Math.max(Math.trunc(Number(sp.get("limit"))) || 300, 1), 5000),
    orderBy: sp.get("order") === "score" ? "score" : "recent",
  }).map(({ description, resumeJson, insights, ...j }) => ({ ...j, hasDescription: !!description, hasResume: !!resumeJson, hasInsights: !!insights }));
  return ok(jobs);
}
