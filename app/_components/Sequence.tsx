"use client";

import { Check, Pause, Play, Send, Square, X } from "lucide-react";
import { api } from "./api";
import { hasSequence, usePoll, useSequence } from "./hooks";
import { Notice } from "./ui";

export interface SeqJob {
  id: number;
  title: string;
  company: string;
  url: string;
  status: string;
  score: number | null;
  publishedAt: string | null;
  workplace: string;
}

/** Abertas e não concluídas primeiro; depois home office (se for a preferência), maior nota e, no empate, a mais recente. */
export function sequenceOrder<T extends SeqJob>(jobs: T[], remoteFirst = true): T[] {
  const remote = (j: T) => Number(remoteFirst && j.workplace === "remote");
  const when = (j: T) => (j.publishedAt ? new Date(j.publishedAt).getTime() || 0 : 0);
  return [...jobs].sort((a, b) => Number(b.status === "aberta") - Number(a.status === "aberta") || remote(b) - remote(a) || (b.score ?? 0) - (a.score ?? 0) || when(b) - when(a));
}

/** Envio em sequência: uma vaga por vez, a próxima abre depois que você envia. */
export function Sequence({ jobs, remoteFirst, ext, onChange }: { jobs: SeqJob[]; remoteFirst: boolean; ext: string | null; onChange: () => void }) {
  const { data } = usePoll<{ appliedToday: number; settings: { dailyGoal: number } }>("/api/status", 5000);
  const s = useSequence(hasSequence(ext));
  const seq = s.seq;
  const sent = data?.appliedToday ?? 0;
  const goal = data?.settings.dailyGoal ?? 10;
  const open = jobs.filter((j) => j.status === "aberta");
  const active = seq && seq.state !== "done";

  async function answer(j: SeqJob, wasSent: boolean) {
    await api(`/api/jobs/${j.id}`, { method: "PATCH", body: { status: wasSent ? "aplicada" : "pronta" } });
    onChange();
  }

  return (
    <section className="panel mb-5 p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-display text-xl font-semibold">{sent >= goal ? "Meta de hoje cumprida" : "Envio em sequência"}</h2>
          <p className="mt-1 text-[15px] text-muted">
            {active
              ? `Vaga ${seq.pos} de ${seq.total}: ${seq.current?.title ?? ""}${seq.state === "paused" ? ". Pausado." : ""}`
              : seq
                ? `Terminou: ${seq.sent} enviadas, ${seq.skipped} puladas, ${seq.closed} encerradas pelo site.`
                : "Abre uma vaga por vez. Você envia e a próxima abre sozinha."}
          </p>
          <div className="mt-3 flex items-center gap-3" title={`Meta de hoje\nVocê enviou ${sent} de ${goal} candidaturas. A meta muda em Ajustes.`}>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--glass-strong)]" role="progressbar" aria-label="Meta de hoje" aria-valuenow={sent} aria-valuemin={0} aria-valuemax={goal}>
              <div className="grad h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, (sent / goal) * 100)}%` }} />
            </div>
            <span className="text-sm font-semibold tabular-nums">
              {sent} de {goal} hoje
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {active ? (
            <>
              {seq.state === "paused" ? (
                <button title={"Continuar\nVolta para a vaga em que você parou e segue a sequência."} className="btn-primary" onClick={s.resume}>
                  <Play /> Continuar
                </button>
              ) : (
                <button title={"Pausar\nA vaga atual fica aberta, mas a próxima não abre até você continuar."} className="btn-soft" onClick={s.pause}>
                  <Pause /> Pausar
                </button>
              )}
              <button title={"Encerrar\nTermina a sequência. As vagas que faltam continuam na fila."} className="btn-soft" onClick={s.stop}>
                <Square /> Encerrar
              </button>
            </>
          ) : (
            <button title={"Enviar em sequência\nAbre a primeira vaga da lista, já preenchida. Você revisa e envia, e a próxima abre sozinha. Vale só para o que está filtrado abaixo."} className="btn-primary" disabled={!jobs.length || !hasSequence(ext)} onClick={() => s.start(sequenceOrder(jobs, remoteFirst))}>
              <Send /> Enviar em sequência
            </button>
          )}
        </div>
      </div>

      {ext && !hasSequence(ext) && (
        <div className="mt-4 [&>div]:mb-0">
          <Notice>
            Falta atualizar a extensão. No Chrome, abra <code className="chip">chrome://extensions</code>, clique na seta circular do cartão TENET e recarregue esta página.
          </Notice>
        </div>
      )}

      {!active && open.length > 0 && (
        <details className="mt-5 border-t border-line pt-4">
          <summary className="cursor-pointer font-semibold">
            Você abriu {open.length} {open.length === 1 ? "vaga e não registrou o envio" : "vagas e não registrou o envio"}. Chegou a enviar?
          </summary>
          <ul className="mt-3 space-y-2">
            {open.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 basis-60 truncate">
                  {j.title} <span className="text-muted">{j.company}</span>
                </span>
                <button title={"Enviei\nRegistra a candidatura e passa a vaga para Vagas em curso."} className="btn-soft btn-sm" onClick={() => answer(j, true)}>
                  <Check /> Enviei
                </button>
                <button title={"Não enviei\nDevolve a vaga para a fila, como pronta."} className="btn-ghost btn-sm" onClick={() => answer(j, false)}>
                  <X /> Não enviei
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
