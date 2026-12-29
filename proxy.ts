import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
/** Abertas pelo navegador sem cabeçalho próprio: login do Google (ida e volta) e o PDF mostrado na página da vaga. */
const NO_HEADER = /^\/api\/(gmail\/(auth|callback)|jobs\/\d+\/pdf)$/;

/**
 * O painel não tem senha: quem protege é só responder a este computador.
 * - Host diferente de localhost: um site malicioso pode apontar o próprio domínio para 127.0.0.1 (DNS rebinding) e ler tudo.
 * - API sem X-Tenet: outro site não consegue mandar esse cabeçalho sem um preflight que nunca é aprovado.
 */
export default function proxy(req: NextRequest) {
  const deny = (error: string) => NextResponse.json({ error }, { status: 403 });
  if (!LOCAL.test(req.headers.get("host") ?? "")) return deny("endereço não permitido");
  const path = req.nextUrl.pathname;
  if (path.startsWith("/api/")) {
    if (req.headers.get("x-tenet") !== "1") {
      if (!NO_HEADER.test(path)) return deny("cabeçalho X-Tenet ausente");
      if (path !== "/api/gmail/callback" && req.headers.get("sec-fetch-site") === "cross-site") return deny("pedido de outro site");
    }
  }
  return NextResponse.next();
}

export const config = { matcher: "/((?!_next/static|_next/image).*)" };
