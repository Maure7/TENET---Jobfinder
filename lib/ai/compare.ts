import { listJobs } from "../db/repo";
import { loadProfile } from "../profile";
import { getState, setState } from "../settings";
import { resumeGemini, testLocks } from "./gemini";
import { onlyGemini } from "./run";
import { scoreJobs, tailorResume, type ResumeDoc } from "./tasks";

export interface Comparison {
  at: string;
  running: boolean;
  error?: string;
  jobs: {
    id: number;
    title: string;
    company: string;
    claude: { score: number | null; reason: string; summary: string; letter: string };
    gemini: { score?: number; reason?: string; summary?: string; letter?: string; error?: string };
  }[];
}
const g = globalThis as unknown as { __tenetCompare?: boolean };

export function comparison(): Comparison | null {
  const c = getState<Comparison | null>("aiCompare", null);
  // Reiniciou no meio: não fica "rodando" para sempre.
  return c && c.running && !g.__tenetCompare ? { ...c, running: false, error: c.error ?? "A comparação foi interrompida. Rode de novo." } : c;
}

/** Refaz com o Gemini 5 vagas que o Claude já avaliou e escreveu. Não gasta Claude nem altera as vagas. */
export async function compare(): Promise<void> {
  if (g.__tenetCompare) return;
  g.__tenetCompare = true;
  resumeGemini();
  const jobs = listJobs({ status: ["pronta", "aberta", "aplicada"], orderBy: "recent", limit: 200 }).filter((j) => j.resumeJson && j.description).slice(0, 5);
  const c: Comparison = {
    at: new Date().toISOString(),
    running: true,
    jobs: jobs.map((j) => {
      const r = JSON.parse(j.resumeJson!) as ResumeDoc;
      return { id: j.id, title: j.title, company: j.company, claude: { score: j.score, reason: j.reason, summary: r.summary, letter: r.coverLetter }, gemini: {} };
    }),
  };
  setState("aiCompare", c);
  try {
    if (!jobs.length) throw new Error("Ainda não há vagas com currículo pronto para comparar.");
    const locks = await testLocks();
    if (!locks.ok) throw new Error(locks.error);
    const profile = loadProfile();
    const s = await onlyGemini(() => scoreJobs(jobs, profile));
    if (!s.ok) throw new Error(s.error);
    for (const x of s.data) Object.assign(c.jobs.find((j) => j.id === x.id)?.gemini ?? {}, { score: x.score, reason: x.reason });
    setState("aiCompare", c);
    for (const j of jobs) {
      const r = await onlyGemini(() => tailorResume(j, profile, j.lang ?? "pt", j.area === "Escritorio" ? "Escritorio" : "TI"));
      Object.assign(c.jobs.find((x) => x.id === j.id)!.gemini, r.ok ? { summary: r.data.summary, letter: r.data.coverLetter } : { error: r.error });
      setState("aiCompare", c);
    }
  } catch (e) {
    c.error = e instanceof Error ? e.message : String(e);
  } finally {
    g.__tenetCompare = false;
    setState("aiCompare", { ...c, running: false });
  }
}
