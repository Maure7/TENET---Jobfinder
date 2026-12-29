"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, FileText, MailPlus, Trash2 } from "lucide-react";
import { api, fmtDate } from "../_components/api";
import { usePoll } from "../_components/hooks";
import { Empty, PageHeader, Segmented } from "../_components/ui";
import { matchesPlace, parsePlace } from "@/lib/places";
import { PlaceFilter } from "../_components/PlaceFilter";

interface Email {
  id: number; company_name: string | null; place_country: string | null; place_region: string | null; kind: "intro" | "followup"; lang: string; to_addr: string; subject: string; body: string;
  pdf_path: string | null; gmail_draft_id: string | null; status: string; created_at: string; sent_at: string | null;
}

const TONE: Record<string, string> = { pronto: "--warn", rascunho_criado: "--a-text", enviado: "--ok", respondido: "--ok", descartado: "--faint" };
type Filter = "ativos" | "enviado" | "respondido" | "todos";

export default function Emails() {
  const { data, reload } = usePoll<{ emails: Email[]; labels: Record<string, string> }>("/api/emails", 8000);
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("ativos");
  const [place, setPlace] = useState("");
  const all = (data?.emails ?? []).filter((e) => matchesPlace(parsePlace(e.place_country, e.place_region), place));
  const isActive = (e: Email) => ["pronto", "rascunho_criado"].includes(e.status);
  const emails = all.filter((e) => (filter === "ativos" ? isActive(e) : filter === "todos" || e.status === filter));

  async function act(id: number, body: object) {
    try {
      await api(`/api/emails/${id}`, { body });
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
    reload();
  }

  return (
    <div>
      <PageHeader title="E-mails" help="emails" subtitle="Cada e-mail vira rascunho no seu Gmail com o currículo anexado. Você revisa e envia de lá.">
        <a title={"Rascunhos do Gmail\nAbre o Gmail na pasta Rascunhos. É de lá que você revisa e envia."} className="btn-soft" href="https://mail.google.com/mail/u/0/#drafts" target="_blank">
          <ExternalLink /> Rascunhos do Gmail
        </a>
      </PageHeader>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "ativos", label: "Prontos", count: all.filter(isActive).length, tip: "Escritos e esperando você criar o rascunho ou enviar." },
            { value: "enviado", label: "Enviados", count: all.filter((e) => e.status === "enviado").length, tip: "E-mails que você já enviou pelo Gmail." },
            { value: "respondido", label: "Respondidos", count: all.filter((e) => e.status === "respondido").length, tip: "A empresa respondeu. Confira no Gmail." },
            { value: "todos", label: "Todos", count: all.length, tip: "Todos, inclusive os descartados." },
          ]}
        />
        <PlaceFilter places={(data?.emails ?? []).map((e) => parsePlace(e.place_country, e.place_region))} value={place} onChange={setPlace} />
      </div>

      {!emails.length ? (
        <Empty title={place ? "Nenhum e-mail desta localidade aqui" : "Nenhum e-mail aqui"}>Aprove empresas na aba Empresas e o TENET escreve a apresentação para cada uma.</Empty>
      ) : (
        <ul className="space-y-3">
          {emails.map((e) => {
            const expanded = open === e.id;
            return (
              <li key={e.id} className="panel panel-hover">
                <div className="flex flex-wrap items-center gap-4 p-5">
                  <button title={"Ver o texto\nAbre o e-mail para você ler e corrigir antes de criar o rascunho."} className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left" onClick={() => setOpen(expanded ? null : e.id)}>
                    <span className="g2 grid h-11 w-11 shrink-0 place-items-center grad font-display text-lg font-bold [--r:13px]">{(e.company_name ?? "?")[0]}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-lg font-semibold">{e.company_name ?? "Empresa"}</span>
                      <span className="block truncate text-muted">{e.subject}</span>
                    </span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="chip" style={{ color: `var(${TONE[e.status]})` }}>
                      {data?.labels[e.status] ?? e.status}
                    </span>
                    <span className="chip">{e.kind === "followup" ? "Follow-up" : e.lang.toUpperCase()}</span>
                    {e.pdf_path && (
                      <span className="chip" title={"Com currículo\nO PDF do seu currículo vai anexado neste e-mail."}>
                        <FileText />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {e.status === "pronto" && (
                      <button title={"Criar rascunho\nColoca este e-mail nos Rascunhos do seu Gmail, com o currículo anexado. Nada é enviado."} className="btn-primary" onClick={() => act(e.id, { action: "draft" })}>
                        <MailPlus /> Criar rascunho
                      </button>
                    )}
                    {isActive(e) && (
                      <button className="btn-ghost btn-icon" title={"Descartar\nTira este e-mail da lista. O rascunho que já estiver no Gmail continua lá."} onClick={() => act(e.id, { action: "discard" })}>
                        <Trash2 />
                      </button>
                    )}
                    <button title={"Ver o texto\nAbre o e-mail para você ler e corrigir antes de criar o rascunho."} className="btn-ghost btn-icon" onClick={() => setOpen(expanded ? null : e.id)} aria-label="Ver texto">
                      <ChevronDown className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                </div>
                {expanded && <EmailEditor email={e} onSave={(subject, body) => act(e.id, { action: "edit", subject, body })} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function EmailEditor({ email, onSave }: { email: Email; onSave: (s: string, b: string) => void }) {
  const [subject, setSubject] = useState(email.subject);
  const [body, setBody] = useState(email.body);
  const editable = email.status === "pronto";
  return (
    <div className="space-y-3 border-t border-line p-5">
      <p className="text-sm text-muted">
        Para {email.to_addr}, criado {fmtDate(email.created_at)}
      </p>
      <input className="field font-semibold" value={subject} disabled={!editable} onChange={(e) => setSubject(e.target.value)} />
      <textarea className="field min-h-64" value={body} disabled={!editable} onChange={(e) => setBody(e.target.value)} />
      {editable ? (
        <button title={"Salvar texto\nGuarda o que você mudou no assunto e no texto."} className="btn-primary" onClick={() => onSave(subject, body)}>
          Salvar texto
        </button>
      ) : (
        <p className="text-sm text-muted">Este rascunho já está no Gmail. Edite por lá.</p>
      )}
    </div>
  );
}
