import { gmail, gmailStatus, handleAuthError } from "./auth";
import { buildMime } from "./mime";
import { getEmail, updateEmail, type EmailRow } from "./emails";

/** Cria o rascunho no Gmail do usuário (ele revisa e clica Enviar). */
export async function createDraftFor(emailId: number): Promise<EmailRow> {
  const e = getEmail(emailId);
  if (!e) throw new Error("e-mail não encontrado");
  if (gmailStatus() !== "conectado") return e;
  if (e.gmail_draft_id) return e;
  try {
    let threadId: string | undefined;
    let inReplyTo: string | undefined;
    if (e.parent_id) {
      const parent = getEmail(e.parent_id);
      threadId = parent?.gmail_thread_id ?? undefined;
      if (threadId) {
        const t = await gmail().users.threads.get({ userId: "me", id: threadId, format: "metadata", metadataHeaders: ["Message-ID"] });
        const last = t.data.messages?.at(-1);
        inReplyTo = last?.payload?.headers?.find((h) => h.name?.toLowerCase() === "message-id")?.value ?? undefined;
      }
    }
    const raw = buildMime({ to: e.to_addr, subject: e.subject, body: e.body, attachmentPath: e.pdf_path, inReplyTo });
    const res = await gmail().users.drafts.create({ userId: "me", requestBody: { message: { raw, threadId } } });
    updateEmail(e.id, { gmail_draft_id: res.data.id ?? null, gmail_thread_id: res.data.message?.threadId ?? threadId ?? null, status: "rascunho_criado" });
  } catch (err) {
    handleAuthError(err);
  }
  return getEmail(emailId)!;
}

/** Envia uma mensagem simples (usado só para o resumo diário do usuário para ele mesmo). */
export async function sendToSelf(subject: string, body: string): Promise<void> {
  const g = gmail();
  const me = await g.users.getProfile({ userId: "me" });
  const raw = buildMime({ to: me.data.emailAddress!, subject, body });
  await g.users.messages.send({ userId: "me", requestBody: { raw } });
}
