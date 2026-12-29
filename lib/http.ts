import { NextResponse } from "next/server";

/**
 * Proteção contra sites maliciosos chamando o localhost:3777 pelo navegador (CSRF):
 * toda escrita e toda leitura de dado pessoal exige o cabeçalho X-Tenet, que força um
 * preflight CORS que este servidor nunca aprova. Painel e extensão sempre mandam o cabeçalho.
 */
export function guard(req: Request): NextResponse | null {
  if (req.headers.get("x-tenet") !== "1") return NextResponse.json({ error: "cabeçalho X-Tenet ausente" }, { status: 403 });
  return null;
}

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(e: unknown, status = 400) {
  return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status });
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
