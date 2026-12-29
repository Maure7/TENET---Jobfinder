import { getDb, nowIso } from "../db/client";
import type { Lang } from "../db/repo";

export type EmailStatus = "pronto" | "rascunho_criado" | "enviado" | "respondido" | "descartado";
export const EMAIL_STATUS_LABEL: Record<EmailStatus, string> = {
  pronto: "Pronto (sem Gmail)",
  rascunho_criado: "Rascunho no Gmail",
  enviado: "Enviado",
  respondido: "Respondido",
  descartado: "Descartado",
};

export interface EmailRow {
  id: number;
  company_id: number | null;
  job_id: number | null;
  kind: "intro" | "followup";
  lang: Lang;
  to_addr: string;
  subject: string;
  body: string;
  pdf_path: string | null;
  gmail_draft_id: string | null;
  gmail_thread_id: string | null;
  status: EmailStatus;
  created_at: string;
  sent_at: string | null;
  parent_id: number | null;
}

export function insertEmail(e: Omit<EmailRow, "id" | "created_at" | "sent_at" | "gmail_draft_id" | "gmail_thread_id" | "status"> & { status?: EmailStatus }): number {
  const r = getDb()
    .prepare(
      `INSERT INTO emails (company_id, job_id, kind, lang, to_addr, subject, body, pdf_path, status, created_at, parent_id)
       VALUES (@company_id, @job_id, @kind, @lang, @to_addr, @subject, @body, @pdf_path, @status, @created_at, @parent_id)`,
    )
    .run({ ...e, status: e.status ?? "pronto", created_at: nowIso() });
  return Number(r.lastInsertRowid);
}

export function getEmail(id: number): EmailRow | null {
  return (getDb().prepare("SELECT * FROM emails WHERE id = ?").get(id) as EmailRow) ?? null;
}

export function listEmails(status?: EmailStatus[]): (EmailRow & { company_name: string | null; place_country: string | null; place_region: string | null })[] {
  const where = status?.length ? `WHERE e.status IN (${status.map(() => "?").join(",")})` : "";
  return getDb()
    .prepare(`SELECT e.*, COALESCE(c.name, j.company) AS company_name, COALESCE(c.country, j.country) AS place_country, COALESCE(c.region, j.city) AS place_region
       FROM emails e LEFT JOIN companies c ON c.id = e.company_id LEFT JOIN jobs j ON j.id = e.job_id ${where} ORDER BY e.id DESC`)
    .all(...(status ?? [])) as (EmailRow & { company_name: string | null; place_country: string | null; place_region: string | null })[];
}

export function updateEmail(id: number, patch: Partial<EmailRow>): void {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  getDb()
    .prepare(`UPDATE emails SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`)
    .run({ ...patch, id });
}

export function readyEmailsCount(): number {
  const r = getDb().prepare("SELECT COUNT(*) n FROM emails WHERE status IN ('pronto','rascunho_criado')").get() as { n: number };
  return r.n;
}
