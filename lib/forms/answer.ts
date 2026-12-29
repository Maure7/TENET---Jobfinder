import { cacheAnswer, countByStatus, getCachedAnswer, getJob, normalize, ownAnswers, type Job } from "../db/repo";
import { answerFields, type FieldFacts } from "../ai/tasks";
import type { Exec } from "../ai/claude";
import { loadProfile, type Profile } from "../profile";
import { getPrefs } from "../prefs";
import { readSpecs } from "../specs";
import { formatSalaryAsk } from "../rules/salary";
import { fieldKey, isOpenQuestion, mapField, pickOption, type FormField } from "./mapper";

export interface FormAnswer {
  key: string;
  value: string;
  source: "perfil" | "cache" | "ia";
  open?: boolean; // texto escrito pela IA: o usuário precisa ler antes de enviar
}

const MAX_AI_FIELDS = 30;
/** Aceitar termos é decisão do usuário: o Completar inteligente não marca por ele. */
const CONSENT_RE = /\b(termos?|terms|privacy|privacidade|consent\w*|lgpd|gdpr|concordo|aceito|i agree|i accept|acepto|declaro|certify|autorizo)\b/;
const defaultAsk = () => formatSalaryAsk({ amount: getPrefs().salario.padrao, currency: "BRL", note: "" });

function facts(job: Job | null, profile: Profile, salaryAsk: string): FieldFacts {
  const n = countByStatus();
  const c = (s: string) => n[s] ?? 0;
  return {
    pretensao: salaryAsk,
    inicio: String(profile.disponibilidade.inicio ?? "Imediato"),
    email: profile.contato.email,
    telefone: profile.contato.telefone,
    processos: { enviadas: c("aplicada"), em_analise: c("em_analise"), teste: c("teste"), entrevista: c("entrevista"), oferta: c("oferta") },
    onde_achou_a_vaga: job?.source ?? null,
  };
}

const clip = (s: string, max?: number) => {
  if (!max || max < 1 || s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.endsWith(".") ? cut.length - 1 : -1);
  return end > max * 0.4 ? cut.slice(0, end + 1) : cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).trim();
};

/** Responde os campos de um formulário: regras locais → respostas já dadas → IA (só o que sobrar). */
export async function answerForm(jobId: number | null, fields: FormField[], exec?: Exec, smart?: { page: string }): Promise<{ answers: FormAnswer[]; unanswered: string[]; notes: Record<string, string>; aiError: string | null }> {
  const profile = loadProfile();
  const job = jobId ? getJob(jobId) : null;
  const salaryAsk = job?.salaryAsk ? (JSON.parse(job.salaryAsk).text as string) : defaultAsk();
  const coverLetter = job?.resumeJson ? (JSON.parse(job.resumeJson).coverLetter as string) : null;
  const ctx = { profile, job, salaryAsk, coverLetter };

  const answers: FormAnswer[] = [];
  const pending: FormField[] = [];
  const notes: Record<string, string> = {}; // o que falta o usuário informar
  let aiError: string | null = null;
  for (const f of fields) {
    if (f.type === "file" || f.type === "hidden" || f.type === "submit") continue;
    if (smart && f.type === "checkbox" && CONSENT_RE.test(normalize(`${f.label} ${f.group ?? ""}`))) {
      notes[f.key] = "Leia e marque você, se concordar.";
      continue;
    }
    if (!f.avoid) {
      const local = mapField(f, ctx);
      if (local != null && local !== "") {
        answers.push({ key: f.key, value: local, source: "perfil" });
        continue;
      }
      // Texto aberto depende da vaga: nunca reaproveita a resposta de outra candidatura sem adaptar.
      const cached = isOpenQuestion(f) || f.type === "textarea" ? null : getCachedAnswer(fieldKey(f));
      if (cached) {
        answers.push({ key: f.key, value: cached, source: "cache" });
        continue;
      }
    }
    if (f.label.trim().length >= 2) pending.push(f);
  }

  if (pending.length) {
    const ask = pending.slice(0, MAX_AI_FIELDS).map(({ key, label, type, options, group, hint, maxLength, context, avoid }) => ({ key, label, type, options, group, hint, maxLength, context: smart ? context : undefined, avoid }));
    const r = await answerFields(job, ask, profile, { ...facts(job, profile, salaryAsk), ...(smart ? { computador: readSpecs() } : {}) }, ownAnswers(pending.map(fieldKey)), exec, smart);
    if (!r.ok) aiError = r.error;
    else {
      for (const a of r.data) {
        const f = pending.find((x) => x.key === a.key);
        if (!f) continue;
        if (a.value == null || a.value.trim() === "") {
          if (a.falta) notes[f.key] = a.falta.slice(0, 200);
          continue;
        }
        // No Completar inteligente tudo passa pela leitura do usuário, e nada vira resposta pronta para outras vagas.
        const open = !!smart || isOpenQuestion(f) || f.type === "textarea";
        const text = f.type === "textarea" ? a.value.trim() : a.value.trim().replace(/\s*\n+\s*/g, " ");
        const value = f.options?.length ? pickOption(text, f.options) ?? text : clip(text, f.maxLength);
        answers.push({ key: f.key, value, source: "ia", open });
        if (!open) cacheAnswer(fieldKey(f), f.label, value);
      }
    }
  }

  const answered = new Set(answers.map((a) => a.key));
  const unanswered = fields.filter((f) => f.type !== "file" && f.type !== "hidden" && !answered.has(f.key)).map((f) => f.label || f.key);
  return { answers, unanswered, notes, aiError };
}

/** Números de documento, cartão ou telefone nunca viram exemplo para a IA. */
const PRIVATE_RE = /\d[\d .\-/]{7,}\d/;
const PRIVATE_LABEL = /\b(cpf|rg|cnpj|passport|passaporte|pasaporte|ssn|documento|senha|password|pis|ctps|conta|banco|bank|card|cartao|token|codigo|code|pin)\b/;

/** Guarda o que o usuário escreveu ou corrigiu, para as próximas respostas saírem do jeito dele. */
export function learnAnswer(f: FormField, value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 3000 || f.label.trim().length < 2 || ["file", "password", "hidden"].includes(f.type)) return false;
  if (PRIVATE_RE.test(v) || PRIVATE_LABEL.test(normalize(f.label))) return false;
  // Dado que já vem do perfil (telefone, endereço...): a correção certa é na página Perfil.
  if (mapField(f, { profile: loadProfile(), job: null, salaryAsk: defaultAsk(), coverLetter: "x" }) != null) return false;
  cacheAnswer(fieldKey(f), f.label, v, "voce");
  return true;
}

/** Perguntas comuns de formulário, para copiar à mão onde a extensão não preenche (LinkedIn). Sem documentos e sem IA. */
const COMMON: [label: string, ask: FormField][] = [
  ["Nome completo", { key: "nome", label: "Nome completo", type: "text" }],
  ["E-mail", { key: "email", label: "E-mail", type: "email" }],
  ["Telefone", { key: "telefone", label: "Telefone", type: "text" }],
  ["Cidade", { key: "cidade", label: "Cidade", type: "text" }],
  ["Pretensão salarial", { key: "pretensao", label: "Pretensão salarial", type: "text" }],
  ["Pretensão, só números", { key: "pretensao_num", label: "Pretensão salarial", type: "number" }],
  ["LinkedIn", { key: "linkedin", label: "LinkedIn", type: "text" }],
  ["GitHub", { key: "github", label: "GitHub", type: "text" }],
  ["Inglês", { key: "ingles", label: "Nível de inglês", type: "text" }],
  ["Espanhol", { key: "espanhol", label: "Nível de espanhol", type: "text" }],
  ["Início", { key: "inicio", label: "Disponibilidade para início", type: "text" }],
];

export function commonAnswers(jobId: number): { label: string; value: string }[] {
  const job = getJob(jobId);
  if (!job) return [];
  const ctx = {
    profile: loadProfile(),
    job,
    salaryAsk: job.salaryAsk ? (JSON.parse(job.salaryAsk).text as string) : defaultAsk(),
    coverLetter: null,
  };
  return COMMON.map(([label, f]) => ({ label, value: mapField(f, ctx) ?? "" })).filter((a) => a.value);
}
