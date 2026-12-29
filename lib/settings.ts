import { getDb } from "./db/client";

export interface Settings {
  auto: boolean;
  intervalHours: number;
  scoreThreshold: number;
  dailyAiLimit: number;
  maxPreparePerCycle: number;
  models: { score: string; write: string };
  /** Qual IA faz cada tarefa. O Gemini usa a assinatura do usuário pelo Antigravity CLI. */
  ai: { score: "claude" | "gemini"; write: "claude" | "gemini"; reserve: boolean; models: { score: string; write: string } };
  sources: Record<string, boolean>;
  dailySummaryHour: number;
  followupDays: number;
  /** Vagas home office são buscadas, avaliadas, preparadas e mostradas primeiro. */
  remoteFirst: boolean;
  /** Meta de candidaturas enviadas por dia. */
  dailyGoal: number;
}

export const DEFAULT_SETTINGS: Settings = {
  auto: true,
  intervalHours: 3,
  scoreThreshold: 60,
  dailyAiLimit: 150,
  maxPreparePerCycle: 25,
  models: { score: "haiku", write: "sonnet" },
  ai: { score: "claude", write: "claude", reserve: true, models: { score: "", write: "" } },
  sources: { gupy: true, linkedin: true, remotive: true, himalayas: true, remoteok: true, jobicy: true, weworkremotely: true, arbeitnow: false },
  dailySummaryHour: 8,
  followupDays: 7,
  dailyGoal: 10,
  remoteFirst: true,
};

export function getSettings(): Settings {
  const rows = getDb().prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const stored = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    models: { ...DEFAULT_SETTINGS.models, ...(stored.models ?? {}) },
    ai: { ...DEFAULT_SETTINGS.ai, ...(stored.ai ?? {}) },
    sources: { ...DEFAULT_SETTINGS.sources, ...(stored.sources ?? {}) },
  };
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const db = getDb();
  const stmt = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    stmt.run(k, JSON.stringify(v));
  }
  return getSettings();
}

/** Estado chave-valor interno (ex.: último resumo enviado). */
export function getState<T>(key: string, fallback: T): T {
  const r = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(`state:${key}`) as { value: string } | undefined;
  return r ? (JSON.parse(r.value) as T) : fallback;
}

export function setState(key: string, value: unknown): void {
  getDb()
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(`state:${key}`, JSON.stringify(value));
}
