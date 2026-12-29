"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Check, Copy, ExternalLink, FileText, RefreshCw, SkipForward, Sparkles } from "lucide-react";
import { api } from "../../_components/api";
import { hasSequence, useExtension, usePoll, useSequence } from "../../_components/hooks";
import { Empty, Notice, ScoreRing } from "../../_components/ui";

interface Detail {
  job: { id: number; title: string; company: string; url: string; score: number | null; status: string; resumePdf: string | null; resumeJson: string | null };
}

/** Candidatura à mão, para sites onde a extensão não age (LinkedIn): respostas para copiar e o currículo. */
export default function Candidatura({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, reload } = usePoll<Detail>(`/api/jobs/${id}`, 0);
  const { data: answers } = usePoll<{ label: string; value: string }[]>(`/api/jobs/${id}/answers`, 0);
  const s = useSequence(hasSequence(useExtension()));
  const [done, setDone] = useState<"sent" | "skipped" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  if (error) return <Empty title="Vaga não encontrada" action={<Link title={"Ver a fila\nVolta para as vagas prontas para enviar."} className="btn-soft" href="/fila">Ver a fila</Link>} />;
  if (!data) return null;
  const j = data.job;
  const inSeq = s.seq?.current?.id === j.id;
  const letter = j.resumeJson ? (JSON.parse(j.resumeJson).coverLetter as string | undefined) : undefined;
  const finished = done ?? (j.status === "aplicada" ? "sent" : null);

  async function finish(what: "sent" | "skipped") {
    setErr(null);
    try {
      await api(`/api/jobs/${id}`, { method: "PATCH", body: { status: what === "sent" ? "aplicada" : "pronta" } });
      if (inSeq) (what === "sent" ? s.applied : s.skip)(j.id);
      setDone(what);
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }
  async function ask() {
    setAsking(true);
    setErr(null);
    setReply(null);
    try {
      const r = await api<{ answers: { value: string }[] }>("/api/ext/answers", { body: { jobId: j.id, url: j.url, fields: [{ key: "q", label: q.trim(), type: "textarea" }] } });
      if (r.answers[0]) setReply(r.answers[0].value);
      else setErr("O seu perfil não tem essa informação. Responda você mesmo essa pergunta.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setAsking(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex items-start gap-5">
        <ScoreRing value={j.score} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[30px] leading-[1.1] font-bold text-balance">{j.title}</h1>
          <p className="mt-1 text-lg text-muted">{j.company || "Empresa não informada"}</p>
          <p className="mt-3 max-w-[62ch] text-[15px] text-muted">O LinkedIn não permite extensões que preenchem por você. Abra a vaga, copie as respostas daqui e volte para registrar.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a title={"Abrir a vaga\nAbre o LinkedIn em outra aba. Deixe esta aberta para copiar as respostas."} className="btn-primary" href={j.url} target="_blank">
              <ExternalLink /> Abrir a vaga
            </a>
            {j.resumePdf && (
              <a title={"Currículo desta vaga\nAbre o PDF. Baixe e anexe no LinkedIn."} className="btn-soft" href={`/api/jobs/${j.id}/pdf`} target="_blank">
                <FileText /> Currículo
              </a>
            )}
          </div>
        </div>
      </header>

      {err && <Notice tone="bad">{err}</Notice>}

      <section className="panel p-6">
        <h2 className="font-display mb-3 text-lg font-semibold">Respostas para copiar</h2>
        <ul className="divide-y divide-line">
          {(answers ?? []).map((a) => (
            <Row key={a.label} label={a.label} value={a.value} />
          ))}
          {letter && <Row label="Apresentação" value={letter} />}
        </ul>
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-lg font-semibold">Outra pergunta do formulário</h2>
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
        >
          <input className="field min-w-0 flex-1 basis-64" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cole a pergunta aqui" aria-label="Pergunta do formulário" />
          <button title={"Responder\nA IA escreve a resposta do seu jeito, só com o que está no seu perfil."} className="btn-soft" disabled={asking || q.trim().length < 3}>
            {asking ? <RefreshCw className="animate-spin" /> : <Sparkles />} {asking ? "Escrevendo…" : "Responder"}
          </button>
        </form>
        {reply && (
          <ul className="mt-3">
            <Row label="Resposta" value={reply} />
          </ul>
        )}
      </section>

      <section className="panel flex flex-wrap items-center gap-3 p-6">
        {finished ? (
          <p className="font-semibold">
            {finished === "sent" ? "Candidatura registrada." : "Vaga pulada. Ela continua na fila."} {done && s.seq?.state === "running" && "Abrindo a próxima…"}
          </p>
        ) : (
          <>
            <button title={"Enviei\nRegistra a candidatura no TENET. Se estiver em sequência, abre a próxima."} className="btn-primary" onClick={() => finish("sent")}>
              <Check /> {inSeq ? "Enviei, próxima" : "Enviei"}
            </button>
            {inSeq && (
              <button title={"Pular\nDeixa esta vaga na fila e abre a próxima."} className="btn-soft" onClick={() => finish("skipped")}>
                <SkipForward /> Pular
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex items-start gap-4 py-3">
      <span className="w-40 shrink-0 text-sm text-muted">{label}</span>
      <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{value}</span>
      <button
        title="Copia a resposta"
        className="btn-ghost btn-sm shrink-0"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check /> : <Copy />} {copied ? "Copiado" : "Copiar"}
      </button>
    </li>
  );
}
