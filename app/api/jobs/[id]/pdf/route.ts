import fs from "node:fs";
import path from "node:path";
import { getJob } from "@/lib/db/repo";
import { fail } from "@/lib/http";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = getJob(Number((await params).id));
  if (!job?.resumePdf || !fs.existsSync(job.resumePdf)) return fail("currículo ainda não gerado", 404);
  const name = path.basename(job.resumePdf);
  return new Response(fs.readFileSync(job.resumePdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}
