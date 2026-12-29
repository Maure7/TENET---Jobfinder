"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, MessagesSquare, RefreshCw, Sparkles } from "lucide-react";
import type { Interview as Data } from "@/lib/interview";
import { api } from "./api";
import { Notice } from "./ui";

/** Treino de entrevista da vaga: preparação e uma pergunta por vez, com correção. */
export function Interview({ jobId, saved, onChange }: { jobId: number; saved: string | null; onChange: () => void }) {
  const data: Data | null = saved ? JSON.parse(saved) : null;
  const [i, setI] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"prep" | "fix" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function call(kind: "prep" | "fix", body: object) {
    setBusy(kind);
    setErr(null);
    try {
      await api(`/api/jobs/${jobId}/interview`, { body });
      onChange();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  const q = data?.perguntas[Math.min(i, data.perguntas.length - 1)];
  const past = q && data?.treino[q.pergunta];
  const text = q ? (drafts[q.pergunta] ?? past?.resposta ?? "") : "";
  const go = (n: number) => {
    setI(n);
    setShow(false);
    setErr(null);
  };

  return (
    <section id="treino" className="panel p-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-52 flex-1">
          <h2 className="font-display flex items-center gap-2.5 text-xl font-semibold">
            <MessagesSquare size={20} className="text-accent" /> Treino de entrevista
          </h2>
          <p className="mt-1 text-muted">
            {data ? `Você respondeu ${Object.keys(data.treino).length} de ${data.perguntas.length} perguntas.` : "Perguntas prováveis desta vaga, com respostas montadas a partir do seu perfil."}
          </p>
        </div>
        <button title={data ? "Novo treino\nGera perguntas novas e apaga as respostas deste treino." : "Treinar entrevista\nA IA monta perguntas prováveis para esta vaga. Você responde e ela corrige."} className={data ? "btn-ghost btn-sm" : "btn-primary"} disabled={!!busy} onClick={() => call("prep", {})}>
          {busy === "prep" ? <RefreshCw className="animate-spin" /> : data ? <RefreshCw /> : <Sparkles />}
          {busy === "prep" ? "Montando o treino" : data ? "Gerar de novo" : "Preparar entrevista"}
        </button>
      </div>
      {err && (
        <div className="mt-4 [&>*]:mb-0">
          <Notice tone="bad">{err}</Notice>
        </div>
      )}

      {data && q && (
        <>
          <div className="mt-6 border-t border-line pt-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-sm text-muted">
                Pergunta {i + 1} de {data.perguntas.length}
              </span>
              <span className="flex gap-1">
                <button title="Pergunta anterior" aria-label="Pergunta anterior" className="btn-ghost btn-icon" disabled={i === 0} onClick={() => go(i - 1)}>
                  <ChevronLeft />
                </button>
                <button title="Próxima pergunta" aria-label="Próxima pergunta" className="btn-ghost btn-icon" disabled={i >= data.perguntas.length - 1} onClick={() => go(i + 1)}>
                  <ChevronRight />
                </button>
              </span>
            </div>
            <h3 className="font-display max-w-[52ch] text-lg font-semibold">{q.pergunta}</h3>
            <p className="mt-1 text-sm text-muted">{q.porque}</p>
            <textarea className="field mt-4 min-h-32" aria-label="Sua resposta" placeholder="Responda como falaria na entrevista" value={text} onChange={(e) => setDrafts((d) => ({ ...d, [q.pergunta]: e.target.value }))} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button title={"Corrigir\nA IA lê a sua resposta e diz o que está bom e o que melhorar."} className="btn-primary" disabled={!!busy || text.trim().length < 10} onClick={() => call("fix", { question: q.pergunta, answer: text })}>
                {busy === "fix" ? <RefreshCw className="animate-spin" /> : <Sparkles />} {busy === "fix" ? "Corrigindo" : "Corrigir minha resposta"}
              </button>
              <button title={"Ver um exemplo\nMostra uma resposta possível, feita só com os fatos do seu perfil."} aria-expanded={show} className="btn-soft" onClick={() => setShow((v) => !v)}>
                {show ? "Esconder exemplo" : "Ver exemplo de resposta"}
              </button>
            </div>
            {show && <p className="mt-4 max-w-[72ch] leading-relaxed text-muted">{q.resposta}</p>}
            {past && (
              <div className="mt-5 grid gap-5 lg:grid-cols-2">
                <List title="O que ficou bom" items={past.correcao.bom} />
                <List title="O que melhorar" items={past.correcao.melhorar} />
                <div className="lg:col-span-2">
                  <h4 className="mb-2 text-sm font-semibold text-muted">Sua resposta, melhorada</h4>
                  <p className="max-w-[72ch] leading-relaxed">{past.correcao.versao}</p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 grid gap-6 border-t border-line pt-5 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 font-semibold">Pontos fracos, com resposta honesta</h3>
              <ul className="space-y-4">
                {data.pontosFracos.map((p) => (
                  <li key={p.ponto}>
                    <p className="font-medium">{p.ponto}</p>
                    <p className="mt-1 text-[15px] text-muted">{p.resposta}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-6">
              <List title="Estude antes" items={data.estudar} />
              <List title="Pergunte à empresa" items={data.perguntasEmpresa} />
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold text-muted">{title}</h4>
      <ul className="space-y-2 text-[15px]">
        {items.map((x) => (
          <li key={x} className="flex gap-2.5">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full grad" />
            <span>{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
