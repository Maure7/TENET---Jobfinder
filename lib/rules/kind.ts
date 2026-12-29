import { normalize } from "../db/repo";

export type JobKind = "aprendiz" | "estagio" | "emprego";
export const KIND_LABEL: Record<JobKind, string> = { aprendiz: "Jovem aprendiz", estagio: "Estágio", emprego: "Emprego" };

const APPRENTICE = /\b(aprendiz|aprendizes|apprentice|apprenticeship)\b/;
const INTERN = /\b(estagio|estagios|estagiario|estagiaria|estagiarios|estagiarias|intern|interns|internship|pasante|pasantia|becario|becaria)\b/;

/** Tipo da vaga pelo cargo; na dúvida, pelo contrato que o portal informa. */
export function jobKind(job: { title: string; contract?: string | null }): JobKind {
  for (const text of [normalize(job.title), normalize(job.contract ?? "")]) {
    if (APPRENTICE.test(text)) return "aprendiz";
    if (INTERN.test(text)) return "estagio";
  }
  return "emprego";
}

/** Horas por dia ditas no anúncio ("6h/dia", "30 horas semanais"). null = não diz. */
export function dailyHours(text: string): number | null {
  const t = normalize(text);
  const day = t.match(/\b([4-8]) ?(?:h|hs|hr|hrs|hora|horas) (?:por dia|ao dia|diarias?|dia)\b/);
  if (day) return Number(day[1]);
  const week = t.match(/\b(20|24|25|30|36|40|44) ?(?:h|hs|hr|hrs|horas) (?:semanais|semanal|por semana|semana)\b/);
  return week ? Math.min(8, Math.round(Number(week[1]) / 5)) : null;
}
