import { registerCycleHook } from "../pipeline/scheduler";
import { gmailStatus } from "./auth";
import { createDraftFor } from "./drafts";
import { listEmails } from "./emails";
import { handleRepliesAndFollowups, maybeSendDailySummary, refreshSentStatus, syncInbox } from "./sync";

/** No fim de cada ciclo: rascunhos pendentes, status de envio, respostas, follow-ups, funil e resumo diário. */
export function registerGmailHooks() {
  registerCycleHook(async (report) => {
    if (gmailStatus() !== "conectado") {
      report.extra.gmail = "não conectado";
      return;
    }
    for (const e of listEmails(["pronto"])) await createDraftFor(e.id);
    const sent = await refreshSentStatus();
    const rf = await handleRepliesAndFollowups();
    const inbox = await syncInbox();
    const summary = await maybeSendDailySummary();
    report.extra.gmail = { sent, ...rf, ...inbox, summary };
  });
}
