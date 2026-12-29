import { getDb, nowIso } from "./client";

export type Workplace = "onsite" | "hybrid" | "remote" | "unknown";
export type Area = "TI" | "Escritorio";
export type Lang = "pt" | "en" | "es";

export const JOB_STATUSES = [
  "coletada",
  "descartada_filtro",
  "avaliar",
  "descartada_nota",
  "preparar",
  "pronta",
  "aberta",
  "aplicada",
  "em_analise",
  "teste",
  "entrevista",
  "oferta",
  "reprovada",
  "erro_ia",
  "arquivada",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Etapas que contam como "já me candidatei". */
export const APPLIED_STAGES: JobStatus[] = ["aplicada", "em_analise", "teste", "entrevista", "oferta", "reprovada"];

export const STATUS_LABEL: Record<JobStatus, string> = {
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

export interface NewJob {
  source: string;
  externalId?: string | null;
  url: string;
  title: string;
  company?: string;
  city?: string;
  state?: string;
  country?: string;
  workplace?: Workplace;
  contract?: string;
  salaryText?: string;
  salaryMin?: number | null;
  currency?: string | null;
  description?: string;
  publishedAt?: string | null;
}

export interface Job {
  id: number;
  source: string;
  externalId: string | null;
  url: string;
  title: string;
  company: string;
  city: string;
  state: string;
  country: string;
  workplace: Workplace;
  contract: string;
  salaryText: string;
  salaryMin: number | null;
  currency: string | null;
  description: string;
  publishedAt: string | null;
  collectedAt: string;
  status: JobStatus;
  score: number | null;
  area: Area | null;
  lang: Lang | null;
  reason: string;
  locationClass: string | null;
  salaryAsk: string | null;
  resumePdf: string | null;
  resumeJson: string | null;
  appliedAt: string | null;
  stageUpdatedAt: string | null;
  insights: string | null;
  confirmedExtras: string | null;
  companyId: number | null;
  interview: string | null;
}

export function normalize(s: string): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function dedupeKey(j: Pick<NewJob, "company" | "title" | "city">): string {
  return [normalize(j.company ?? ""), normalize(j.title), normalize(j.city ?? "")].join("|");
}

const COLS: Record<keyof Job, string> = {
  id: "id",
  source: "source",
  externalId: "external_id",
  url: "url",
  title: "title",
  company: "company",
  city: "city",
  state: "state",
  country: "country",
  workplace: "workplace",
  contract: "contract",
  salaryText: "salary_text",
  salaryMin: "salary_min",
  currency: "currency",
  description: "description",
  publishedAt: "published_at",
  collectedAt: "collected_at",
  status: "status",
  score: "score",
  area: "area",
  lang: "lang",
  reason: "reason",
  locationClass: "location_class",
  salaryAsk: "salary_ask",
  resumePdf: "resume_pdf",
  resumeJson: "resume_json",
  appliedAt: "applied_at",
  stageUpdatedAt: "stage_updated_at",
  insights: "insights",
  confirmedExtras: "confirmed_extras",
  companyId: "company_id",
  interview: "interview",
};

function rowToJob(r: Record<string, unknown>): Job {
  const out: Record<string, unknown> = {};
  for (const [k, col] of Object.entries(COLS)) out[k] = r[col];
  return out as unknown as Job;
}

export function findByExternal(source: string, externalId: string): number | null {
  const r = getDb().prepare("SELECT id FROM jobs WHERE source = ? AND external_id = ?").get(source, externalId) as { id: number } | undefined;
  return r?.id ?? null;
}

export function upsertJob(j: NewJob): { id: number; created: boolean } {
  const db = getDb();
  const key = dedupeKey(j);
  const existing = db.prepare("SELECT id FROM jobs WHERE dedupe_key = ?").get(key) as { id: number } | undefined;
  if (existing) return { id: existing.id, created: false };
  const res = db
    .prepare(
      `INSERT INTO jobs (source, external_id, url, title, company, city, state, country, workplace, contract,
        salary_text, salary_min, currency, description, published_at, collected_at, status, dedupe_key)
       VALUES (@source, @externalId, @url, @title, @company, @city, @state, @country, @workplace, @contract,
        @salaryText, @salaryMin, @currency, @description, @publishedAt, @collectedAt, 'coletada', @key)`,
    )
    .run({
      source: j.source,
      externalId: j.externalId ?? null,
      url: j.url,
      title: j.title.trim(),
      company: (j.company ?? "").trim(),
      city: j.city ?? "",
      state: j.state ?? "",
      country: j.country ?? "",
      workplace: j.workplace ?? "unknown",
      contract: j.contract ?? "",
      salaryText: j.salaryText ?? "",
      salaryMin: j.salaryMin ?? null,
      currency: j.currency ?? null,
      description: j.description ?? "",
      publishedAt: j.publishedAt ?? null,
      collectedAt: nowIso(),
      key,
    });
  const id = Number(res.lastInsertRowid);
  addEvent(id, "coletada", j.source);
  return { id, created: true };
}

export function getJob(id: number): Job | null {
  const r = getDb().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? rowToJob(r) : null;
}

export interface JobFilter {
  status?: JobStatus | JobStatus[];
  source?: string;
  area?: Area;
  q?: string;
  companyId?: number;
  limit?: number;
  orderBy?: "score" | "recent";
}

export function listJobs(f: JobFilter = {}): Job[] {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.status) {
    const arr = Array.isArray(f.status) ? f.status : [f.status];
    where.push(`status IN (${arr.map(() => "?").join(",")})`);
    params.push(...arr);
  }
  if (f.source) {
    where.push("source = ?");
    params.push(f.source);
  }
  if (f.area) {
    where.push("area = ?");
    params.push(f.area);
  }
  if (f.companyId) {
    where.push("company_id = ?");
    params.push(f.companyId);
  }
  if (f.q) {
    where.push("(title LIKE ? OR company LIKE ? OR city LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  const order = f.orderBy === "score" ? "score DESC NULLS LAST, id DESC" : "id DESC";
  const sql = `SELECT * FROM jobs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT ${f.limit ?? 500}`;
  return (getDb().prepare(sql).all(...params) as Record<string, unknown>[]).map(rowToJob);
}

export function updateJob(id: number, patch: Partial<Omit<Job, "id">>): void {
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(patch)) {
    const col = COLS[k as keyof Job];
    if (!col) continue;
    sets.push(`${col} = @${k}`);
    params[k] = v;
  }
  if (!sets.length) return;
  getDb().prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = @id`).run(params);
}

export function setStatus(id: number, status: JobStatus, detail = ""): void {
  const patch: Partial<Job> = { status, stageUpdatedAt: nowIso() };
  if (status === "aplicada") patch.appliedAt = nowIso();
  updateJob(id, patch);
  addEvent(id, status, detail);
}

export function addEvent(jobId: number | null, type: string, detail = ""): void {
  getDb().prepare("INSERT INTO events (job_id, type, detail, at) VALUES (?, ?, ?, ?)").run(jobId, type, detail, nowIso());
}

export interface EventRow {
  id: number;
  job_id: number | null;
  type: string;
  detail: string;
  at: string;
}

export function listEvents(jobId?: number, limit = 100): EventRow[] {
  const db = getDb();
  return (
    jobId
      ? db.prepare("SELECT * FROM events WHERE job_id = ? ORDER BY id DESC LIMIT ?").all(jobId, limit)
      : db.prepare("SELECT * FROM events ORDER BY id DESC LIMIT ?").all(limit)
  ) as EventRow[];
}

export function countByStatus(): Record<string, number> {
  const rows = getDb().prepare("SELECT status, COUNT(*) n FROM jobs GROUP BY status").all() as { status: string; n: number }[];
  return Object.fromEntries(rows.map((r) => [r.status, r.n]));
}

export function appliedToday(): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const r = getDb().prepare("SELECT COUNT(*) n FROM jobs WHERE applied_at >= ?").get(start.toISOString()) as { n: number };
  return r.n;
}

// ---------- form answers cache ----------
export function getCachedAnswer(key: string): string | null {
  const r = getDb().prepare("SELECT answer FROM form_answers WHERE key = ?").get(key) as { answer: string } | undefined;
  return r?.answer ?? null;
}

/** "voce" = escrita ou corrigida pelo usuário: vale mais que a da IA e nunca é trocada por ela. */
export function cacheAnswer(key: string, label: string, answer: string, source: "ia" | "voce" = "ia"): void {
  getDb()
    .prepare(
      `INSERT INTO form_answers (key, label, answer, updated_at, source) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET answer = excluded.answer, updated_at = excluded.updated_at, source = excluded.source
       WHERE excluded.source = 'voce' OR form_answers.source <> 'voce'`,
    )
    .run(key, label, answer, nowIso(), source);
}

/** Textos que o próprio usuário escreveu ou corrigiu em formulários: mostram à IA como ele responde. */
export function ownAnswers(keys: string[] = [], limit = 6): { pergunta: string; resposta: string }[] {
  // keys: perguntas de agora que ele já respondeu antes entram sempre, mesmo curtas.
  const same = keys.map(() => "?").join(",");
  return getDb()
    .prepare(`SELECT label pergunta, answer resposta FROM form_answers WHERE source = 'voce' AND (key IN (${same}) OR length(answer) >= 40) ORDER BY key IN (${same}) DESC, updated_at DESC LIMIT ?`)
    .all(...keys, ...keys, keys.length + limit) as { pergunta: string; resposta: string }[];
}
