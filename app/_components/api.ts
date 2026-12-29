"use client";

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown; raw?: string }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined || init?.raw !== undefined ? "POST" : "GET"),
    headers: { "X-Tenet": "1", ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: init?.raw ?? (init?.body !== undefined ? JSON.stringify(init.body) : undefined),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Erro ${res.status}`);
  return data as T;
}

export const STATUS_LABEL: Record<string, string> = {
  coletada: "Coletada",
  descartada_filtro: "Descartada (filtro)",
  avaliar: "Aguardando IA",
  descartada_nota: "Descartada (nota)",
  preparar: "Preparando",
  pronta: "Pronta para enviar",
  aberta: "Aberta no Chrome",
  aplicada: "Aplicada",
  em_analise: "Em análise",
  teste: "Teste",
  entrevista: "Entrevista",
  oferta: "Oferta",
  reprovada: "Reprovada",
  erro_ia: "Erro na IA",
  arquivada: "Arquivada",
};

export const SOURCE_LABEL: Record<string, string> = {
  gupy: "Gupy",
  linkedin: "LinkedIn",
  remotive: "Remotive",
  himalayas: "Himalayas",
  remoteok: "Remote OK",
  jobicy: "Jobicy",
  weworkremotely: "We Work Remotely",
  inhire: "InHire",
  greenhouse: "Greenhouse",
  recruitcrm: "Recruit CRM",
  pagina: "Site da empresa",
  manual: "Manual",
};

export const LOCATION_LABEL: Record<string, string> = {
  casa: "Na sua cidade",
  regiao: "Na sua região",
  outra_cidade: "Outra cidade",
  remoto_br: "Home office, Brasil",
  remoto_exterior: "Home office, exterior",
  pais_vizinho: "País vizinho",
  exterior_presencial: "Exterior presencial",
};

/** Tipos em que o TENET pede menos: emprego comum não precisa de etiqueta. */
export const KIND_LABEL: Record<string, string> = { aprendiz: "Jovem aprendiz", estagio: "Estágio" };

export const WORKPLACE_LABEL: Record<string, string> = { onsite: "Presencial", hybrid: "Híbrido", remote: "Home office", unknown: "—" };

export function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function country(j: { country: string; city: string; workplace: string }) {
  if (j.city && /brasil|brazil/i.test(j.country || "Brasil")) return "Brasil";
  return j.country || (j.workplace === "remote" ? "Home office" : "Brasil");
}

/** "Campinas", "Home office, Brasil", "Home office" — curto, sem listas enormes de países. */
export function placeOf(j: { city: string; country: string; workplace: string }) {
  const city = (j.city || "").split(",")[0].trim();
  if (city) return city;
  const c = (j.country || "").split(",")[0].trim();
  if (j.workplace === "remote") return c && c.length < 20 ? `Home office, ${c}` : "Home office";
  return c || "Brasil";
}
