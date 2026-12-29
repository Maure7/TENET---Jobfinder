import { getDb, nowIso } from "../db/client";
import { APPLIED_STAGES, listJobs, normalize, setStatus, STATUS_LABEL, appliedToday, countByStatus } from "../db/repo";
import { classifyEmail, writeFollowup } from "../ai/tasks";
import { loadProfile } from "../profile";
import { getSettings, getState, setState } from "../settings";
import { gmail, handleAuthError } from "./auth";
import { createDraftFor, sendToSelf } from "./drafts";
import { insertEmail, listEmails, readyEmailsCount, updateEmail } from "./emails";

/** Rascunho que sumiu do Gmail e virou mensagem enviada → "enviado". */
export async function refreshSentStatus(): Promise<number> {
  const g = gmail();
  let n = 0;
  for (const e of listEmails(["rascunho_criado"])) {
    if (!e.gmail_draft_id) continue;
    try {
      await g.users.drafts.get({ userId: "me", id: e.gmail_draft_id });
    } catch (err) {
      if ((err as { code?: number }).code !== 404) handleAuthError(err);
      // rascunho não existe mais: foi enviado (ou apagado). Confere a thread.
      if (!e.gmail_thread_id) continue;
      const t = await g.users.threads.get({ userId: "me", id: e.gmail_thread_id, format: "minimal" });
      const sent = t.data.messages?.find((m) => m.labelIds?.includes("SENT"));
      updateEmail(e.id, sent ? { status: "enviado", sent_at: new Date(Number(sent.internalDate)).toISOString() } : { status: "descartado" });
      n++;
    }
  }
  return n;
}

/** Respostas nas threads dos e-mails enviados → "respondido". Sem resposta há N dias → rascunho de follow-up (uma vez). */
export async function handleRepliesAndFollowups(): Promise<{ replies: number; followups: number }> {
  const g = gmail();
  const settings = getSettings();
  const profile = loadProfile();
  let replies = 0;
  let followups = 0;
  const all = listEmails();
  for (const e of all.filter((x) => x.status === "enviado" && x.kind === "intro" && x.gmail_thread_id)) {
    const t = await g.users.threads.get({ userId: "me", id: e.gmail_thread_id!, format: "minimal" });
    const fromOthers = t.data.messages?.some((m) => !m.labelIds?.includes("SENT"));
    if (fromOthers) {
      updateEmail(e.id, { status: "respondido" });
      getDb().prepare("UPDATE companies SET status = 'respondeu' WHERE id = ?").run(e.company_id);
      replies++;
      continue;
    }
    const days = (Date.now() - new Date(e.sent_at ?? e.created_at).getTime()) / 86400_000;
    const hasFollowup = all.some((x) => x.parent_id === e.id);
    if (days >= settings.followupDays && !hasFollowup) {
      const r = await writeFollowup({ subject: e.subject, body: e.body, company: e.company_name ?? "" }, e.lang, profile);
      if (!r.ok) continue;
      const id = insertEmail({ company_id: e.company_id, job_id: e.job_id, kind: "followup", lang: e.lang, to_addr: e.to_addr, subject: r.data.subject, body: r.data.body, pdf_path: null, parent_id: e.id });
      await createDraftFor(id);
      followups++;
    }
  }
  return { replies, followups };
}

const NOISE_SENDERS = /(linkedin\.com|jobalerts|newsletter|no-reply@accounts|marketing|promo)/i;

/** Lê e-mails novos e atualiza o funil das candidaturas. */
export async function syncInbox(): Promise<{ read: number; updated: number }> {
  const g = gmail();
  const since = getState<string | null>("gmailSyncAt", null);
  const after = since ? Math.floor(new Date(since).getTime() / 1000) : Math.floor(Date.now() / 1000) - 14 * 86400;
  const startedAt = nowIso();

  const jobs = listJobs({ status: [...APPLIED_STAGES, "aberta"] });
  const companies = getDb().prepare("SELECT id, name FROM companies WHERE status IN ('contatada','respondeu')").all() as { id: number; name: string }[];
  const candidates = [
    ...jobs.map((j) => ({ jobId: j.id, company: j.company, title: j.title })),
    ...companies.map((c) => ({ companyId: c.id, company: c.name })),
  ];
  if (!candidates.length) {
    setState("gmailSyncAt", startedAt);
    return { read: 0, updated: 0 };
  }

  let read = 0;
  let updated = 0;
  try {
    const list = await g.users.messages.list({ userId: "me", q: `after:${after} -from:me -category:promotions -category:social`, maxResults: 100 });
    for (const m of list.data.messages ?? []) {
      const msg = await g.users.messages.get({ userId: "me", id: m.id!, format: "metadata", metadataHeaders: ["From", "Subject"] });
      const h = (n: string) => msg.data.payload?.headers?.find((x) => x.name === n)?.value ?? "";
      const from = h("From");
      const subject = h("Subject");
      const snippet = msg.data.snippet ?? "";
      read++;
      if (NOISE_SENDERS.test(from) && !/gupy/i.test(from)) continue;
      // Só gasta IA se o e-mail cita alguma empresa candidata.
      const text = normalize(`${from} ${subject} ${snippet}`);
      const matches = candidates.filter((c) => {
        const name = normalize(c.company);
        return name.length >= 3 && text.includes(name);
      });
      if (!matches.length) continue;
      const r = await classifyEmail({ from, subject, snippet }, matches);
      if (!r.ok || r.data.stage === "outro") continue;
      if (r.data.jobId && jobs.some((j) => j.id === r.data.jobId)) {
        setStatus(r.data.jobId, r.data.stage, `E-mail: ${r.data.summary}`);
        updated++;
      }
      if (r.data.companyId) {
        getDb().prepare("UPDATE companies SET status = 'respondeu' WHERE id = ?").run(r.data.companyId);
        updated++;
      }
    }
  } catch (err) {
    handleAuthError(err);
  }
  setState("gmailSyncAt", startedAt);
  return { read, updated };
}

/** Resumo diário (uma vez por dia, depois do horário configurado). */
export async function maybeSendDailySummary(): Promise<boolean> {
  const s = getSettings();
  const today = new Date().toISOString().slice(0, 10);
  if (new Date().getHours() < s.dailySummaryHour || getState<string>("summarySentOn", "") === today) return false;
  const c = countByStatus();
  const top = listJobs({ status: "pronta", orderBy: "score", limit: 10 });
  const lines = [
    "Resumo do TENET",
    "",
    `Vagas prontas para enviar: ${c.pronta ?? 0}`,
    `E-mails prontos: ${readyEmailsCount()}`,
    `Aplicadas ontem/hoje: ${appliedToday()}`,
    `Em análise: ${c.em_analise ?? 0} · Testes: ${c.teste ?? 0} · Entrevistas: ${c.entrevista ?? 0} · Ofertas: ${c.oferta ?? 0}`,
    "",
    "Melhores vagas na fila:",
    ...top.map((j) => `• [${j.score}] ${j.title} — ${j.company} (${j.city || j.country || "remoto"})`),
    "",
    "Abra o painel: http://localhost:3777",
  ];
  await sendToSelf(`TENET: ${c.pronta ?? 0} vagas prontas, ${c.entrevista ?? 0} entrevistas`, lines.join("\n"));
  setState("summarySentOn", today);
  return true;
}

export { STATUS_LABEL };
