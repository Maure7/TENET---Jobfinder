import { getEmail, updateEmail } from "@/lib/gmail/emails";
import { createDraftFor } from "@/lib/gmail/drafts";
import { body, fail, guard, ok } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  const id = Number((await params).id);
  const b = await body<{ action: "draft" | "discard" | "edit"; subject?: string; body?: string }>(req);
  try {
    if (b.action === "discard") updateEmail(id, { status: "descartado" });
    else if (b.action === "edit") updateEmail(id, { subject: b.subject ?? getEmail(id)!.subject, body: b.body ?? getEmail(id)!.body });
    else if (b.action === "draft") await createDraftFor(id);
    return ok({ email: getEmail(id) });
  } catch (e) {
    return fail(e);
  }
}
