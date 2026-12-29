import Database from "better-sqlite3";
import { dataPath } from "../paths";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  external_id TEXT,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  workplace TEXT NOT NULL DEFAULT 'unknown',
  contract TEXT NOT NULL DEFAULT '',
  salary_text TEXT NOT NULL DEFAULT '',
  salary_min REAL,
  currency TEXT,
  description TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  collected_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'coletada',
  score INTEGER,
  area TEXT,
  lang TEXT,
  reason TEXT NOT NULL DEFAULT '',
  location_class TEXT,
  salary_ask TEXT,
  resume_pdf TEXT,
  resume_json TEXT,
  applied_at TEXT,
  stage_updated_at TEXT,
  dedupe_key TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_job ON events(job_id);

CREATE TABLE IF NOT EXISTS form_answers (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  answer TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  website TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  careers_url TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_source TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'sugerida',
  created_at TEXT NOT NULL,
  UNIQUE(name, country)
);

CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  job_id INTEGER,
  kind TEXT NOT NULL,
  lang TEXT NOT NULL,
  to_addr TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  pdf_path TEXT,
  gmail_draft_id TEXT,
  gmail_thread_id TEXT,
  status TEXT NOT NULL DEFAULT 'pronto',
  created_at TEXT NOT NULL,
  sent_at TEXT,
  parent_id INTEGER
);

CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task TEXT NOT NULL,
  ok INTEGER NOT NULL,
  error TEXT,
  ms INTEGER,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

/** Colunas adicionadas depois da v1 (ALTER TABLE só se faltar). */
const ADDED_COLUMNS: [table: string, column: string, type: string][] = [
  ["jobs", "insights", "TEXT"], // resumo da vaga + match com o currículo (JSON)
  ["jobs", "confirmed_extras", "TEXT"], // conhecimentos que o usuário confirmou ter para esta vaga (JSON)
  ["ai_calls", "tokens_in", "INTEGER"], // entrada (inclui cache) informada pelo claude -p
  ["ai_calls", "tokens_out", "INTEGER"],
  ["ai_calls", "cost_usd", "REAL"],
  ["ai_calls", "provider", "TEXT NOT NULL DEFAULT 'claude'"],
  ["form_answers", "source", "TEXT NOT NULL DEFAULT 'ia'"], // "voce" = escrita ou corrigida pelo usuário
  ["jobs", "interview", "TEXT"], // treino de entrevista (JSON)
  ["jobs", "company_id", "INTEGER"], // vaga achada na página de uma empresa seguida
  ["companies", "followed", "INTEGER NOT NULL DEFAULT 0"],
  ["companies", "board", "TEXT NOT NULL DEFAULT ''"], // "portal:apelido" de onde vêm as vagas
  ["companies", "checked_at", "TEXT"],
  ["companies", "check_error", "TEXT NOT NULL DEFAULT ''"],
];

function migrate(db: Database.Database) {
  for (const [table, column, type] of ADDED_COLUMNS) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

const g = globalThis as unknown as { __tenetDb?: Database.Database };

export function getDb(): Database.Database {
  if (!g.__tenetDb) {
    const db = new Database(dataPath("tenet.db"));
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.exec(SCHEMA);
    migrate(db);
    g.__tenetDb = db;
  }
  return g.__tenetDb;
}

/** Só para testes: fecha e esquece o banco atual. */
export function resetDbForTests(): void {
  g.__tenetDb?.close();
  g.__tenetDb = undefined;
}

export function nowIso(): string {
  return new Date().toISOString();
}
