import type { NewJob } from "../db/repo";

export interface Collector {
  name: string;
  collect(): Promise<NewJob[]>;
}

export const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

const lastHit = new Map<string, number>();

/** fetch com User-Agent de navegador, timeout e pausa mínima por host (ritmo humano). */
export async function politeFetch(url: string, minGapMs = 3000, timeoutMs = 25000): Promise<Response> {
  const host = new URL(url).host;
  // performance.now(): o relógio do PC pode ser corrigido no meio da busca, e a pausa viraria horas.
  const wait = (lastHit.get(host) ?? -Infinity) + minGapMs - performance.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastHit.set(host, performance.now());
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json,text/html;q=0.9,*/*;q=0.8", "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8,es;q=0.7" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${host} respondeu ${res.status}`);
  return res;
}

export function stripHtml(html: string): string {
  return (html ?? "")
    .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export const SEARCH_TERMS = {
  pt: [
    "suporte técnico", "help desk", "analista de suporte", "técnico de informática", "desenvolvedor júnior",
    "desenvolvedor front-end", "desenvolvedor react", "desenvolvedor mobile", "estágio ti", "estágio desenvolvimento", "service desk", "jovem aprendiz", "auxiliar administrativo",
    "assistente administrativo",
  ],
  en: ["it support", "help desk", "technical support", "junior developer", "frontend developer", "react developer", "customer support"],
  es: ["soporte técnico", "desarrollador junior"],
};
