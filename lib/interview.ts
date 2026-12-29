import { getJob, updateJob } from "./db/repo";
import { interviewFeedback, interviewPrep, type InterviewFeedback, type InterviewPrep } from "./ai/tasks";
import type { Exec } from "./ai/claude";
import { loadProfile } from "./profile";

/** Preparação salva na vaga; "treino" guarda a última resposta e a correção de cada pergunta. */
export interface Interview extends InterviewPrep {
  at: string;
  treino: Record<string, { resposta: string; correcao: InterviewFeedback }>;
}

export const interviewOf = (j: { interview: string | null }): Interview | null => (j.interview ? JSON.parse(j.interview) : null);
const confirmed = (j: { confirmedExtras: string | null }): string[] => (j.confirmedExtras ? JSON.parse(j.confirmedExtras) : []);

export async function prepareInterview(id: number, exec?: Exec): Promise<Interview> {
  const job = getJob(id);
  if (!job) throw new Error("vaga não encontrada");
  if (!job.description) throw new Error("Esta vaga não tem descrição para montar o treino.");
  const r = await interviewPrep(job, loadProfile(), confirmed(job), exec);
  if (!r.ok) throw new Error(r.error);
  const data: Interview = { ...r.data, at: new Date().toISOString(), treino: {} };
  updateJob(id, { interview: JSON.stringify(data) });
  return data;
}

export async function practice(id: number, question: string, answer: string, exec?: Exec): Promise<Interview> {
  const job = getJob(id);
  const data = job && interviewOf(job);
  if (!job || !data) throw new Error("Gere o treino antes de responder.");
  const q = data.perguntas.find((p) => p.pergunta === question);
  if (!q) throw new Error("pergunta não encontrada");
  const text = answer.trim();
  if (text.length < 10) throw new Error("Escreva uma resposta um pouco maior.");
  const r = await interviewFeedback(job, question, text.slice(0, 4000), loadProfile(), confirmed(job), exec);
  if (!r.ok) throw new Error(r.error);
  // Relê: outra resposta pode ter sido salva enquanto a IA corrigia esta.
  const now = interviewOf(getJob(id)!) ?? data;
  now.treino[question] = { resposta: text, correcao: r.data };
  updateJob(id, { interview: JSON.stringify(now) });
  return now;
}
