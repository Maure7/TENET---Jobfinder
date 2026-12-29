import { fail, guard } from "@/lib/http";
import { renderPng } from "@/lib/resume/pdf";
import { readSpecs, specsHtml } from "@/lib/specs";

/** Print das especificações deste computador, para vagas que pedem esse anexo. */
export async function GET(req: Request) {
  const g = guard(req);
  if (g) return g;
  try {
    const png = await renderPng(specsHtml(readSpecs()));
    return new Response(new Uint8Array(png), {
      headers: { "Content-Type": "image/png", "Content-Disposition": "inline; filename*=UTF-8''Computer_Specifications.png" },
    });
  } catch (e) {
    return fail(e, 500);
  }
}
