import { addEvent, getJob, normalize, updateJob, type Job, type Lang } from "../db/repo";
import { estimateSalaryUY, jobInsights, tailorResume, type ResumeDoc } from "../ai/tasks";
import type { Exec } from "../ai/claude";
import { dataPath } from "../paths";
import { loadProfile, saveProfile, type Profile } from "../profile";
import { buildResumeModel } from "../resume/build";
import { photoDataUrl, renderPdf } from "../resume/pdf";
import { renderResumeHtml } from "../resume/template";
import { getPrefs } from "../prefs";
import { classifyLocation } from "../rules/locations";
import { formatSalaryAsk, salaryAsk } from "../rules/salary";

/** Foto só nos lugares que o perfil marca em busca.foto_em (sem foto é o padrão). */
export function wantsPhoto(job: Pick<Job, "city" | "state" | "country" | "workplace" | "source">): boolean {
  return getPrefs().fotoEm.includes(classifyLocation(job));
}

export function resumeFileName(profile: Profile, job: Job, lang: Lang): string {
  const first = profile.pessoal.nome_completo.split(" ")[0];
  const last = profile.pessoal.nome_completo.split(" ").pop();
  const company = normalize(job.company).replace(/ /g, "_").slice(0, 30) || "vaga";
  const word = { pt: "Curriculo", en: "Resume", es: "CV" }[lang];
  const ascii = (x = "") => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return `${word}_${ascii(first)}_${ascii(last)}_${company}.pdf`;
}

export async function renderResumePdf(doc: ResumeDoc, job: Job, lang: Lang, profile = loadProfile()): Promise<string> {
  const photo = wantsPhoto(job);
  const model = buildResumeModel(doc, profile, lang, photo);
  const html = renderResumeHtml(model, photo ? photoDataUrl() : undefined);
  return renderPdf(html, dataPath("out", String(job.id), resumeFileName(profile, job, lang)));
}

/** Adapta currículo + carta + pretensão para uma vaga já avaliada. */
export async function prepareJob(job: Job, exec?: Exec): Promise<{ ok: true; pdf: string } | { ok: false; error: string }> {
  const profile = loadProfile();
  const lang = (job.lang ?? "pt") as Lang;
  const base = job.area === "Escritorio" ? "Escritorio" : "TI";
  const confirmed = confirmedOf(job);
  const r = await tailorResume(job, profile, lang, base, exec, confirmed);
  if (!r.ok) return r;

  let ask = salaryAsk({ ...job, currency: job.currency }, job.area);
  if (ask.amount == null && ask.currency === "UYU") {
    const uy = await estimateSalaryUY(job, exec);
    if (uy.ok) ask = { amount: uy.data.amount, currency: "UYU", note: uy.data.note };
  }

  const pdf = await renderResumePdf(r.data, job, lang, profile);
  updateJob(job.id, {
    resumePdf: pdf,
    resumeJson: JSON.stringify(r.data),
    salaryAsk: JSON.stringify({ ...ask, text: formatSalaryAsk(ask) }),
    locationClass: classifyLocation(job),
  });
  // Resumo da vaga + match (barato, Haiku). Falhar aqui não impede a vaga de ficar pronta.
  await refreshInsights(getJob(job.id)!, exec).catch(() => {});
  return { ok: true, pdf };
}

export function confirmedOf(job: Pick<Job, "confirmedExtras">): string[] {
  try {
    return job.confirmedExtras ? (JSON.parse(job.confirmedExtras) as string[]) : [];
  } catch {
    return [];
  }
}

/** Gera (ou refaz) o resumo da vaga e o match com o currículo atual. */
export async function refreshInsights(job: Job, exec?: Exec) {
  const resume = job.resumeJson ? JSON.parse(job.resumeJson) : null;
  const r = await jobInsights(job, resume, loadProfile(), confirmedOf(job), exec);
  if (r.ok) updateJob(job.id, { insights: JSON.stringify({ ...r.data, at: new Date().toISOString() }) });
  return r;
}

/**
 * O usuário confirmou que sabe itens que o currículo não mostrava: refaz o currículo só desta vaga com eles.
 * Opcionalmente guarda os itens no perfil, para valerem nas próximas vagas.
 */
export async function boostResume(jobId: number, items: string[], saveToProfile: boolean, exec?: Exec) {
  const job = getJob(jobId);
  if (!job) return { ok: false as const, error: "vaga não encontrada" };
  const clean = [...new Set(items.map((x) => x.trim()).filter(Boolean))].slice(0, 15);
  if (!clean.length) return { ok: false as const, error: "nenhum item marcado" };
  const all = [...new Set([...confirmedOf(job), ...clean])];
  updateJob(jobId, { confirmedExtras: JSON.stringify(all) });
  if (saveToProfile) {
    const p = loadProfile() as Profile & { habilidades: Record<string, string[]> };
    const list = new Set(p.habilidades.confirmados_por_mim ?? []);
    clean.forEach((x) => list.add(x));
    p.habilidades.confirmados_por_mim = [...list];
    saveProfile(p);
  }
  const r = await prepareJob(getJob(jobId)!, exec);
  if (r.ok) addEvent(jobId, "curriculo", `currículo refeito com: ${clean.join(", ")}`);
  return r;
}
