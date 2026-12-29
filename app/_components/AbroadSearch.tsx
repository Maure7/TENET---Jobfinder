"use client";

import { useState } from "react";
import { ExternalLink, Globe, RefreshCw, X } from "lucide-react";
import { api } from "./api";
import { usePoll } from "./hooks";
import { Notice, Segmented } from "./ui";

type Focus = "ambos" | "dev" | "suporte";
interface Status {
  running: boolean;
  step: string;
  ai: { calls: number; limit: number };
  lastReport: {
    startedAt: string;
    abroad?: Focus;
    collected: Record<string, { new: number }>;
    passedFilter: number;
    prepared: number;
    waiting?: number;
    errors: string[];
  } | null;
}

const indeed = (host: string, q: string, l: string) => `https://${host}/jobs?${new URLSearchParams({ q, l, sort: "date" })}`;
/** O Indeed bloqueia robôs: aqui só abrimos a pesquisa pronta no navegador do usuário. */
const INDEED: { label: string; focus: Focus; url: string }[] = [
  { label: "EUA, dev júnior", focus: "dev", url: indeed("www.indeed.com", "junior developer", "Remote") },
  { label: "EUA, suporte de TI", focus: "suporte", url: indeed("www.indeed.com", "it support entry level", "Remote") },
  { label: "Portugal, dev júnior", focus: "dev", url: indeed("pt.indeed.com", "programador junior", "Remoto") },
  { label: "Portugal, suporte de TI", focus: "suporte", url: indeed("pt.indeed.com", "helpdesk", "Remoto") },
  { label: "Espanha, dev júnior", focus: "dev", url: indeed("es.indeed.com", "desarrollador junior", "Teletrabajo") },
  { label: "Espanha, suporte de TI", focus: "suporte", url: indeed("es.indeed.com", "soporte técnico helpdesk", "Teletrabajo") },
];

/** Painel da tela Para enviar: busca só vagas remotas no exterior. */
export function AbroadSearch({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { data: s, reload } = usePoll<Status>("/api/status", 3000);
  const [focus, setFocus] = useState<Focus>("ambos");
  const [askedAt, setAskedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setError(null);
    const at = new Date().toISOString();
    try {
      const r = await api<{ started: boolean; reason?: string }>("/api/run", { body: { abroad: focus } });
      if (!r.started) return setError("Outra busca está rodando. Espere ela terminar e tente de novo.");
      setAskedAt(at);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const running = !!s?.running;
  const r = s?.lastReport;
  const done = !running && askedAt && r?.abroad && r.startedAt >= askedAt ? r : null;
  const fresh = done ? Object.values(done.collected).reduce((n, c) => n + c.new, 0) : 0;
  const noAi = !!s && s.ai.calls >= s.ai.limit;

  return (
    <section className="panel mb-5 p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Vagas remotas no exterior</h2>
          <p className="mt-1 text-sm text-muted">Vagas de início de carreira que aceitam quem mora no Brasil. As de fora vêm primeiro; as remotas brasileiras que aparecerem também entram.</p>
        </div>
        <button title={"Fechar\nFecha esta busca. O que já foi encontrado continua na fila."} aria-label="Fechar" className="btn-ghost btn-icon" onClick={onClose}>
          <X />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented<Focus>
          value={focus}
          onChange={setFocus}
          options={[
            { value: "ambos", label: "Os dois" },
            { value: "dev", label: "Dev júnior" },
            { value: "suporte", label: "Suporte de TI" },
          ]}
        />
        <button title={"Buscar agora\nProcura vagas home office que aceitam gente do Brasil nos portais internacionais e prepara as que combinam."} className="btn-primary" disabled={running || !s} onClick={start}>
          {running ? <RefreshCw className="animate-spin" /> : <Globe />}
          {running ? "Buscando" : "Buscar agora"}
        </button>
        {running && <span className="text-sm text-accent">{s?.step || "Trabalhando"}…</span>}
      </div>

      <div className="mt-4 empty:hidden [&>*]:mb-0">
        {error ? (
          <Notice tone="bad">{error}</Notice>
        ) : done ? (
          <Notice tone={done.prepared ? "ok" : "info"}>
            {fresh === 0 ? "Nenhuma vaga nova desde a última busca." : `${fresh} vagas novas, ${done.passedFilter} servem para o seu nível, ${done.prepared} prontas para enviar.`}
            {!!done.waiting && (noAi ? ` ${done.waiting} esperam a IA: o limite de hoje acabou. Elas seguem amanhã ou se você aumentar o limite em Ajustes.` : ` ${done.waiting} ficam para a próxima busca automática.`)}
            {done.prepared > 0 && (
              <button title={"Ver as vagas\nFiltra a fila para mostrar só home office."} className="ml-2 cursor-pointer font-semibold text-accent hover:underline" onClick={onDone}>
                Ver as remotas
              </button>
            )}
          </Notice>
        ) : noAi && !running ? (
          <Notice>O limite de IA de hoje acabou. A busca funciona, mas os currículos só saem amanhã ou se você aumentar o limite em Ajustes.</Notice>
        ) : null}
      </div>

      <div className="mt-5 border-t border-[var(--line)] pt-4">
        <p className="mb-3 text-sm text-muted">O Indeed bloqueia robôs. Estes botões abrem a pesquisa pronta para você. Confira se a vaga aceita quem mora no Brasil.</p>
        <div className="flex flex-wrap gap-2">
          {INDEED.filter((i) => focus === "ambos" || i.focus === focus).map((i) => (
            <a key={i.url} title={"Pesquisar no Indeed\nO Indeed bloqueia robôs. O link abre a pesquisa pronta para você olhar."} className="btn-soft" href={i.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> {i.label}
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
