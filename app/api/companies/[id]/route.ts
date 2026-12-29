import { approveCompany, draftIntroEmail, getCompany, setCompany } from "@/lib/companies";
import { discoverBoard, saveFollowed } from "@/lib/companies/follow";
import { triggerRun } from "@/lib/pipeline/scheduler";
import { body, fail, guard, ok } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = guard(req);
  if (g) return g;
  const id = Number((await params).id);
  const b = await body<{ action: "approve" | "reject" | "draft" | "follow" | "unfollow" | "jobs" | "link"; link?: string; email?: string; area?: "TI" | "Escritorio" }>(req);
  try {
    if (b.action === "unfollow") setCompany(id, { followed: 0 });
    else if (b.action === "jobs") return ok(triggerRun({ companies: [id] }));
    else if (b.action === "follow" || b.action === "link") {
      const c = getCompany(id);
      if (!c) return fail("empresa não encontrada", 404);
      const link = (b.action === "link" ? b.link : c.website)?.trim() ?? "";
      const board = await discoverBoard(c.name, link && !/^https?:\/\//i.test(link) ? `https://${link}` : link).catch((e) => {
        if (b.action === "link") throw new Error("Não consegui abrir esse link. Confira o endereço.", { cause: e });
        return null;
      });
      if (b.action === "link" && !board) return fail("Abri o link, mas não reconheci vagas nele. Tente o endereço da lista de vagas.");
      saveFollowed({ name: c.name, board });
      return ok({ company: getCompany(id), found: !!board, run: board ? triggerRun({ companies: [id] }) : null });
    } else if (b.action === "reject") setCompany(id, { status: "rejeitada" });
    else if (b.action === "approve") await approveCompany(id);
    else if (b.action === "draft") {
      if (b.email) setCompany(id, { contact_email: b.email.trim(), contact_source: "informado por você" });
      await draftIntroEmail(id, b.area ?? "TI");
    }
    return ok({ company: getCompany(id) });
  } catch (e) {
    return fail(e);
  }
}
