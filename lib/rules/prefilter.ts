import { normalize, type Area, type NewJob } from "../db/repo";
import { classifyLocation, remoteAllowsBrazil, type LocationClass } from "./locations";
import { getPrefs } from "../prefs";
import { jobKind, KIND_LABEL } from "./kind";
import { announcedBrl, parseSalary } from "./salary";

const TI_WORDS = [
  "suporte", "help desk", "helpdesk", "service desk", "servicedesk", "tecnico de informatica", "tecnico em informatica",
  "tecnico de ti", "tecnico em ti", "analista de ti", "auxiliar de ti", "assistente de ti", "estagio em ti", "estagio ti",
  "estagiario de ti", "infraestrutura", "redes", "sysadmin", "desenvolvedor", "desenvolvedora", "developer", "programador",
  "programadora", "front end", "frontend", "back end", "backend", "full stack", "fullstack", "mobile", "flutter", "react",
  "javascript", "typescript", "node", "web", "software", "qa", "testes", "it support", "technical support", "tech support",
  "desktop support", "application support", "software support", "support engineer", "support technician", "it technician",
  "it specialist", "programmer", "data center", "datacenter", "l1 support", "information technology", "soporte", "mesa de ayuda", "desarrollador", "desarrolladora", "engineer", "sistemas", "ti ",
];

const OFFICE_WORDS = [
  "auxiliar administrativo", "assistente administrativo", "administrativo", "administrativa", "auxiliar de escritorio",
  "assistente de escritorio", "recepcionista", "recepcao", "secretario", "secretaria", "atendimento", "faturamento",
  "auxiliar financeiro", "assistente financeiro", "jovem aprendiz", "aprendiz", "estagio administrativo", "office assistant",
  "administrative assistant", "customer support", "customer service", "data entry", "asistente administrativo",
  "auxiliar de oficina", "atencion al cliente", "backoffice", "back office",
];

const EXCLUDE_WORDS = [
  "senior", "sr", "especialista", "coordenador", "coordenadora", "gerente", "head", "lead", "staff", "principal",
  "diretor", "diretora", "manager", "arquiteto", "arquiteta", "architect", "supervisor", "supervisora", "socio",
  "vendedor", "vendedora", "consultor de vendas", "representante comercial", "motorista",
];

export interface PrefilterResult {
  ok: boolean;
  reason: string;
  area?: Area;
  locationClass: LocationClass;
}

function hasWord(text: string, words: string[]): string | null {
  const padded = ` ${text} `;
  for (const w of words) if (padded.includes(` ${w.trim()} `) || (w.length > 6 && padded.includes(w))) return w.trim();
  return null;
}

/** Área pelo cargo quando não há dúvida (só palavras de TI ou só de escritório). null = ambíguo, a IA decide. */
export function titleArea(title: string): Area | null {
  const t = normalize(title);
  const ti = hasWord(t, TI_WORDS);
  const office = hasWord(t, OFFICE_WORDS);
  if (ti && !office) return "TI";
  if (office && !ti) return "Escritorio";
  return null;
}

/** O título diz que é vaga de entrada? */
export function isEntryTitle(title: string): boolean {
  return /\b(junior|jr|estagio|estagiario|estagiaria|trainee|intern|internship|new grad|associate|aprendiz)\b/.test(normalize(title));
}

/** Vaga reservada a pessoas com deficiência, dito no título ("Exclusiva PCD", "Banco Afirmativo..."). */
export function isPcdOnly(title: string): boolean {
  const t = normalize(title);
  return /\b(pcds?|deficiencias?)\b/.test(t) && !/\b(tambem|extensiva|inclusive)\b/.test(t);
}

/** Filtro barato (sem IA). Decide se a vaga merece gastar cota do Claude. */
export const MAX_AGE_DAYS = 45;

export function prefilter(job: NewJob): PrefilterResult {
  const title = normalize(job.title);
  const locationClass = classifyLocation(job);

  // Portais (Gupy principalmente) continuam listando anúncios encerrados há meses.
  if (job.publishedAt) {
    const age = (Date.now() - new Date(job.publishedAt).getTime()) / 86_400_000;
    if (age > MAX_AGE_DAYS) return { ok: false, reason: `Anúncio antigo (${Math.round(age)} dias), provavelmente encerrado`, locationClass };
  }

  const excluded = hasWord(title, EXCLUDE_WORDS);
  if (excluded) return { ok: false, reason: `Cargo acima do nível ("${excluded}")`, locationClass };

  const ti = hasWord(title, TI_WORDS);
  const office = hasWord(title, OFFICE_WORDS);
  if (!ti && !office) return { ok: false, reason: "Cargo fora de TI/escritório", locationClass };
  const area: Area = ti ? "TI" : "Escritorio";

  const desc = normalize(job.description ?? "");
  const years = [...desc.matchAll(/(\d{1,2})\s*(?:\+\s*)?(?:anos|years|anos de experiencia|anos)/g)].map((m) => Number(m[1]));
  // Em vaga de entrada, "10 anos" quase sempre é a idade da empresa; quem julga a exigência é a IA.
  if (!isEntryTitle(job.title) && years.some((y) => y >= 4 && y <= 20)) return { ok: false, reason: "Pede 4+ anos de experiência", area, locationClass };

  if (locationClass === "exterior_presencial") return { ok: false, reason: "Presencial no exterior", area, locationClass };
  if (locationClass === "remoto_exterior" && !remoteAllowsBrazil(job.country ?? ""))
    return { ok: false, reason: `Remoto restrito a outro país (${job.country})`, area, locationClass };

  if (locationClass === "outra_cidade") {
    const min = getPrefs().salario.outraCidade;
    const paid = job.salaryMin ?? parseSalary(job.salaryText ?? "") ?? announcedBrl(job);
    if (paid != null && paid < min) return { ok: false, reason: `Exige mudança e paga menos de R$ ${min.toLocaleString("pt-BR")} (${paid})`, area, locationClass };
    const kind = jobKind(job);
    if (kind !== "emprego" && paid == null) return { ok: false, reason: `${KIND_LABEL[kind]} presencial em outra cidade: não cobre a mudança`, area, locationClass };
  }

  return { ok: true, reason: `${area} · ${locationClass}`, area, locationClass };
}
