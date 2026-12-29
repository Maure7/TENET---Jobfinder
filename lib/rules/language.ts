import { normalize, type Lang, type NewJob } from "../db/repo";
import { HISPANIC_COUNTRIES, isBrazil } from "./locations";

const MARKERS: Record<Lang, string[]> = {
  pt: ["voce", "vaga", "para", "com", "requisitos", "experiencia", "conhecimento", "nao", "sao", "beneficios", "atividades"],
  es: ["usted", "experiencia", "conocimiento", "empresa", "trabajo", "requisitos", "beneficios", "buscamos", "para", "con", "los", "las"],
  en: ["the", "and", "you", "with", "experience", "we", "our", "requirements", "skills", "will", "team"],
};

/** Detecta o idioma predominante de um texto (null se curto demais). */
export function detectLanguage(text: string): Lang | null {
  const words = normalize(text).split(" ");
  if (words.length < 15) return null;
  const counts: Record<Lang, number> = { pt: 0, es: 0, en: 0 };
  const set: Record<Lang, Set<string>> = { pt: new Set(MARKERS.pt), es: new Set(MARKERS.es), en: new Set(MARKERS.en) };
  for (const w of words) for (const l of ["pt", "es", "en"] as Lang[]) if (set[l].has(w)) counts[l]++;
  // "para", "experiencia", "requisitos" são comuns a pt e es: palavras exclusivas decidem.
  const ptOnly = words.filter((w) => ["voce", "nao", "sao", "vaga", "conhecimento", "atividades", "com"].includes(w)).length;
  const esOnly = words.filter((w) => ["usted", "conocimiento", "trabajo", "buscamos", "con", "los", "las", "y"].includes(w)).length;
  if (counts.en > counts.pt && counts.en > counts.es) return "en";
  if (ptOnly === 0 && esOnly === 0) return counts.en > 0 ? "en" : null;
  return ptOnly >= esOnly ? "pt" : "es";
}

export function pickLanguage(job: Pick<NewJob, "country" | "title" | "description">): Lang {
  const detected = detectLanguage(`${job.title} ${job.description ?? ""}`);
  if (detected) return detected;
  const c = job.country ?? "";
  if (!c || isBrazil(c)) return "pt";
  if (HISPANIC_COUNTRIES.some((h) => normalize(c).includes(h))) return "es";
  return "en";
}
