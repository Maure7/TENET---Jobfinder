"use client";

import { useState } from "react";
import { RefreshCw, Scale } from "lucide-react";
import type { Comparison } from "@/lib/ai/compare";
import { api } from "./api";
import { usePoll } from "./hooks";
import { Field, Notice, Toggle } from "./ui";

export interface AiChoice {
  score: "claude" | "gemini";
  write: "claude" | "gemini";
  reserve: boolean;
  models: { score: string; write: string };
}
interface Status {
  state: "nao_instalado" | "sem_login" | "pronto";
  models: { id: string; label: string }[];
  pause: string | null;
  locks: boolean;
  compare: Comparison | null;
}

/** Ajustes: conectar o Gemini, comparar com o Claude e escolher quem faz o quê. */
export function GeminiCard({ ai, patch }: { ai: AiChoice; patch: (ai: AiChoice) => void }) {
  const [fast, setFast] = useState(false);
  const { data: s, reload } = usePoll<Status>("/api/ai/gemini", fast ? 4000 : 0);
  const [err, setErr] = useState<string | null>(null);
  const c = s?.compare;
  const ready = s?.state === "pronto";

  async function start() {
    setErr(null);
    try {
      await api("/api/ai/gemini", { method: "POST" });
      setFast(true);
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="space-y-5">
      {!s ? (
        <p className="text-muted">Verificando a conexão…</p>
      ) : !ready ? (
        <>
          <p className="max-w-[68ch] text-muted">Use a sua assinatura do Gemini no lugar do Claude. O TENET não vê sua senha: você entra na conta pelo programa oficial do Google.</p>
          <ol className="list-decimal space-y-3 pl-5 text-[15px]">
            {s.state === "nao_instalado" && (
              <li>
                No terminal, instale o programa do Google: <code className="chip">curl -fsSL https://antigravity.google/cli/install.sh | bash</code>
              </li>
            )}
            <li>
              Rode <code className="chip">~/.local/bin/agy login</code> e entre com a conta que tem a assinatura.
            </li>
            <li>
              Rode <code className="chip">~/.local/bin/agy</code>, digite <code className="chip">/config</code> e desligue Enable Telemetry, para o Google não guardar seus dados de uso.
            </li>
            <li>Volte aqui e clique em Verificar.</li>
          </ol>
          <button title={"Conferir\nVerifica se o Gemini já está instalado e com a sua conta."} className="btn-soft" onClick={reload}>
            <RefreshCw /> Verificar
          </button>
        </>
      ) : (
        <>
          {s.pause && <Notice>O Gemini está em pausa: {s.pause}.</Notice>}
          {!s.locks && <Notice>Antes de ligar, rode a comparação. Ela também testa se o Gemini está impedido de mexer no seu computador.</Notice>}
          {s.locks && <div className="flex flex-wrap gap-x-7 gap-y-3">
            <Toggle on={ai.score === "gemini"} label="Gemini avalia as vagas" onChange={(v) => patch({ ...ai, score: v ? "gemini" : "claude" })} />
            <Toggle on={ai.write === "gemini"} label="Gemini escreve currículos e e-mails" onChange={(v) => patch({ ...ai, write: v ? "gemini" : "claude" })} />
            <Toggle on={ai.reserve} label="Usar o Claude se o Gemini falhar" onChange={(v) => patch({ ...ai, reserve: v })} />
          </div>}
          {s.models.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["score", "write"] as const).map((t) => (
                <Field key={t} label={t === "score" ? "Modelo para avaliar" : "Modelo para escrever"}>
                  <select title={"Modelo do Gemini\nOs Flash são rápidos. Os Pro escrevem melhor e gastam mais da sua cota."} className="field" value={ai.models[t]} onChange={(e) => patch({ ...ai, models: { ...ai.models, [t]: e.target.value } })}>
                    <option value="">Padrão do Google</option>
                    {s.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button title={"Comparar em 5 vagas\nRefaz com o Gemini 5 vagas que o Claude já avaliou e mostra a diferença. Não muda nada nas vagas."} className="btn-soft" disabled={c?.running} onClick={start}>
              {c?.running ? <RefreshCw className="animate-spin" /> : <Scale />} {c?.running ? "Comparando" : "Comparar em 5 vagas"}
            </button>
            <span className="text-sm text-muted">Não muda suas vagas nem gasta Claude.</span>
          </div>
        </>
      )}
      {err && <Notice tone="bad">{err}</Notice>}
      {c?.error && <Notice tone="bad">{c.error}</Notice>}
      {c?.jobs.map((j) => (
        <details key={j.id} className="border-t border-line pt-4">
          <summary className="cursor-pointer font-medium">
            {j.title}, {j.company}: Claude {j.claude.score ?? "sem nota"}, Gemini {j.gemini.score ?? "sem nota"}
          </summary>
          <div className="mt-3 grid gap-5 text-[15px] lg:grid-cols-2">
            {([["Claude", j.claude], ["Gemini", j.gemini]] as const).map(([name, r]) => (
              <div key={name} className="space-y-3">
                <h4 className="font-semibold">{name}</h4>
                {"error" in r && r.error && <p className="text-bad">{r.error}</p>}
                <p className="text-muted">{r.reason}</p>
                <p>{r.summary}</p>
                <p>{r.letter}</p>
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}
