import { getJob, listJobs, setStatus, updateJob, upsertJob, addEvent, type Job } from "../db/repo";
import { collectAll } from "../collectors";
import { ABROAD_SOURCES, matchesFocus, type AbroadFocus } from "../collectors/abroad";
import { fetchLinkedInDetail } from "../collectors/linkedin";
import { scoreJobs } from "../ai/tasks";
import type { Exec } from "../ai/claude";
import { isExampleProfile, loadProfile } from "../profile";
import { isRemoteClass } from "../rules/locations";
import { getSettings, getState, setState } from "../settings";
import { isEntryTitle, isPcdOnly, prefilter, titleArea } from "../rules/prefilter";
import { pickLanguage } from "../rules/language";
import { prepareJob } from "./prepare";
import { fetchDescription } from "../companies/boards";
import { followedCompanies, importCompanyJobs } from "../companies/follow";

export interface CycleReport {
  startedAt: string;
  finishedAt?: string;
  collected: Record<string, { found: number; new: number; error?: string }>;
  passedFilter: number;
  scored: number;
  prepared: number;
  errors: string[];
  extra: Record<string, unknown>;
  /** Preenchido quando foi a busca só de vagas remotas no exterior. */
  abroad?: AbroadFocus;
  /** Vagas desta busca que passaram no filtro mas ainda não têm nota (limite de IA). */
  waiting?: number;
}

export interface RunState {
  running: boolean;
  step: string;
  lastReport: CycleReport | null;
}

const g = globalThis as unknown as { __tenetRun?: RunState };
export function getRunState(): RunState {
  if (!g.__tenetRun) g.__tenetRun = { running: false, step: "", lastReport: getState<CycleReport | null>("lastReport", null) };
  return g.__tenetRun;
}

function step(s: string) {
  getRunState().step = s;
}

/** Aplica o pré-filtro a uma vaga recém-coletada e decide o próximo status. */
export function triage(job: Job): boolean {
  // Vaga que está agora na página da própria empresa continua aberta, por mais antiga que seja.
  const pf = prefilter(job.companyId ? { ...job, publishedAt: null } : job);
  if (pf.ok && isPcdOnly(job.title) && !loadProfile().pessoal.pcd) Object.assign(pf, { ok: false, reason: "Exclusiva para pessoas com deficiência" });
  if (!pf.ok) {
    updateJob(job.id, { reason: pf.reason, locationClass: pf.locationClass });
    setStatus(job.id, "descartada_filtro", pf.reason);
    return false;
  }
  updateJob(job.id, { area: pf.area ?? null, locationClass: pf.locationClass, lang: pickLanguage(job), reason: "" });
  setStatus(job.id, "avaliar");
  return true;
}

export interface CycleOptions {
  exec?: Exec;
  collect?: typeof collectAll;
  fetchDetail?: typeof fetchLinkedInDetail;
  skipCollect?: boolean;
  /** Só portais internacionais; avalia e prepara apenas as vagas achadas nesta busca. */
  abroad?: AbroadFocus;
  /** Só as vagas destas empresas seguidas ("todas" = todas as seguidas). */
  companies?: number[] | "todas";
  importCompany?: typeof importCompanyJobs;
  afterHooks?: ((report: CycleReport) => Promise<void>)[];
}

const SCORE_BATCH = 8;
const MAX_SCORE_PER_CYCLE = 160; // Haiku em lotes de 8: ~20 chamadas
const MAX_LINKEDIN_DETAILS = 30;

export async function runCycle(opts: CycleOptions = {}): Promise<CycleReport> {
  const state = getRunState();
  if (state.running) throw new Error("Já existe um ciclo rodando");
  if (isExampleProfile()) throw new Error("Preencha o seu perfil antes de buscar vagas");
  state.running = true;
  const settings = getSettings();
  const report: CycleReport = { startedAt: new Date().toISOString(), collected: {}, passedFilter: 0, scored: 0, prepared: 0, errors: [], extra: {} };
  const abroad = opts.abroad;
  if (abroad) report.abroad = abroad;
  const only = !!abroad || !!opts.companies; // busca avulsa: mexe só no que ela mesma achou
  const found = new Set<number>();
  const mine = (j: Job) => !only || found.has(j.id);
  // Na busca do exterior, as de fora passam na frente das remotas brasileiras e, entre elas, as que dizem "júnior".
  const rank = (j: Job) => (j.locationClass === "remoto_exterior" ? 2 : 0) + (isEntryTitle(j.title) ? 1 : 0);
  // Nas empresas seguidas: o que ele pode aceitar sem mudar de cidade e o que é de entrada.
  const near = (j: Job) => (j.locationClass && !["outra_cidade", "exterior_presencial"].includes(j.locationClass) ? 2 : 0) + (isEntryTitle(j.title) ? 1 : 0);
  const home = (j: Job) => (settings.remoteFirst && isRemoteClass(j.locationClass) ? 1 : 0);
  const bestFirst = (a: Job, b: Job) => home(b) - home(a) || (abroad ? rank(b) - rank(a) : opts.companies ? near(b) - near(a) : 0);
  try {
    // 1. Coleta + pré-filtro
    if (!opts.skipCollect && !opts.companies) {
      step(abroad ? "Buscando vagas remotas no exterior" : "Buscando vagas");
      const results = await (opts.collect ?? collectAll)(settings.sources, abroad ? ABROAD_SOURCES : undefined);
      for (const r of results) {
        if (abroad) r.jobs = r.jobs.filter((j) => j.workplace === "remote" && matchesFocus(j.title, abroad));
        let created = 0;
        for (const nj of r.jobs) {
          const { id, created: isNew } = upsertJob(nj);
          found.add(id);
          if (!isNew) continue;
          created++;
          if (triage(getJob(id)!)) report.passedFilter++;
        }
        report.collected[r.source] = { found: r.jobs.length, new: created, error: r.error };
        if (r.error) report.errors.push(`${r.source}: ${r.error}`);
      }
    }

    // 1b. Empresas seguidas: na busca automática, uma vez por dia cada uma.
    if (!opts.skipCollect && !abroad) {
      const list = followedCompanies(opts.companies ?? "vencidas");
      let i = 0;
      const worker = async () => {
        while (i < list.length) {
          const c = list[i++];
          step(`Vendo vagas de ${c.name} (${i}/${list.length})`);
          const r = await (opts.importCompany ?? importCompanyJobs)(c, triage);
          r.ids.forEach((id) => found.add(id));
          report.passedFilter += r.passed;
          if (r.error) report.errors.push(`${c.name}: ${r.error}`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    }

    // 2. LinkedIn: descrição completa para quem passou no filtro (refiltra com ela)
    const needDetail = only ? [] : listJobs({ status: "avaliar", source: "linkedin" }).filter((j) => !j.description).sort(bestFirst).slice(0, MAX_LINKEDIN_DETAILS);
    if (needDetail.length) step(`Lendo ${needDetail.length} vagas do LinkedIn`);
    for (const j of needDetail) {
      try {
        const d = await (opts.fetchDetail ?? fetchLinkedInDetail)(j.externalId!);
        updateJob(j.id, { description: d.description, contract: d.contract || j.contract });
        triage(getJob(j.id)!);
      } catch (e) {
        report.errors.push(`linkedin detalhe ${j.id}: ${e instanceof Error ? e.message : e}`);
        break;
      }
    }

    // 3. Nota da IA em lotes
    const profile = loadProfile();
    const toScore = listJobs({ status: "avaliar", orderBy: "recent", limit: 5000 })
      .filter((j) => mine(j) && (j.source !== "linkedin" || j.description))
      .sort(bestFirst)
      .slice(0, MAX_SCORE_PER_CYCLE);
    for (let i = 0; i < toScore.length; i += SCORE_BATCH) {
      const batch = toScore.slice(i, i + SCORE_BATCH);
      step(`IA avaliando vagas (${i + batch.length}/${toScore.length})`);
      const r = await scoreJobs(batch, profile, opts.exec);
      if (!r.ok) {
        report.errors.push(`nota: ${r.error}`);
        if (/limite|limit|login/i.test(r.error)) break;
        continue;
      }
      for (const s of r.data) {
        const j = batch.find((b) => b.id === s.id);
        if (!j) continue;
        report.scored++;
        // Cargo claramente de TI ou de escritório decide o currículo; a IA só escolhe nos casos mistos.
        updateJob(j.id, { score: s.score, area: titleArea(j.title) ?? s.resumeBase, reason: s.reason });
        setStatus(j.id, s.score >= settings.scoreThreshold ? "preparar" : "descartada_nota", `nota ${s.score}`);
      }
    }

    // 4. Preparar currículo/carta das melhores
    const toPrepare = listJobs({ status: "preparar", orderBy: "score", limit: 5000 })
      .filter(mine)
      .sort(bestFirst)
      .slice(0, settings.maxPreparePerCycle);
    for (const [i, j] of toPrepare.entries()) {
      step(`Preparando currículos (${i + 1}/${toPrepare.length})`);
      const r = await prepareJob(j, opts.exec);
      if (r.ok) {
        report.prepared++;
        setStatus(j.id, "pronta", "currículo e respostas prontos");
      } else {
        report.errors.push(`preparar ${j.id}: ${r.error}`);
        if (/limite|limit|login/i.test(r.error)) break;
        updateJob(j.id, { reason: `Erro ao preparar: ${r.error}` });
        setStatus(j.id, "erro_ia", r.error);
      }
    }

    if (only) report.waiting = listJobs({ status: ["avaliar", "preparar"], limit: 5000 }).filter(mine).length;

    // 5. Ganchos (Gmail, follow-ups, resumo diário)
    for (const h of opts.afterHooks ?? []) {
      try {
        await h(report);
      } catch (e) {
        report.errors.push(`gancho: ${e instanceof Error ? e.message : e}`);
      }
    }
  } catch (e) {
    report.errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    report.finishedAt = new Date().toISOString();
    state.running = false;
    state.step = "";
    state.lastReport = report;
    setState("lastReport", report);
    // Busca avulsa (exterior, empresas) não adia a próxima busca automática.
    if (!only) setState("lastRunAt", report.finishedAt);
    addEvent(null, "ciclo", `novas filtradas ${report.passedFilter}, avaliadas ${report.scored}, prontas ${report.prepared}, erros ${report.errors.length}`);
  }
  return report;
}

/** Repreparar uma vaga manualmente (botão no painel). */
export async function reprepare(id: number) {
  let j = getJob(id);
  if (!j) throw new Error("vaga não encontrada");
  if (!j.description) {
    updateJob(id, { description: await fetchDescription(j) });
    j = getJob(id)!;
  }
  if (!j.area || !j.lang) {
    updateJob(id, { area: j.area ?? titleArea(j.title) ?? "TI", lang: j.lang ?? pickLanguage(j) });
    j = getJob(id)!;
  }
  const r = await prepareJob(j);
  if (r.ok) setStatus(id, "pronta", "repreparada");
  return r;
}
