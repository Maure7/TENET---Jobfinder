"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, LogOut, Puzzle, Sparkles, Upload, Zap } from "lucide-react";
import { api, SOURCE_LABEL } from "../_components/api";
import { useExtension, usePoll } from "../_components/hooks";
import { GeminiCard, type AiChoice } from "../_components/GeminiCard";
import { CatLoading, Field, Notice, PageHeader, Toggle } from "../_components/ui";

interface Settings {
  auto: boolean; remoteFirst: boolean; intervalHours: number; scoreThreshold: number; dailyAiLimit: number; maxPreparePerCycle: number;
  models: { score: string; write: string }; ai: AiChoice; sources: Record<string, boolean>; dailySummaryHour: number; followupDays: number; dailyGoal: number;
}

export default function Config() {
  const { data: s, reload } = usePoll<Settings>("/api/settings", 0);
  const { data: status, reload: reloadStatus } = usePoll<{ gmail: string; extension: string; extensionPath: string }>("/api/status", 0);
  const ext = useExtension();
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("gmail");
    if (g === "ok") setFlash({ ok: true, text: "Gmail conectado." });
    if (g === "erro") setFlash({ ok: false, text: "O Google recusou a conexão. Confira o passo 2 abaixo e tente de novo." });
  }, []);

  if (!s) return <CatLoading />;
  async function patch(p: Partial<Settings>) {
    await api("/api/settings", { method: "PATCH", body: p });
    reload();
  }
  async function uploadCreds(file: File) {
    try {
      await api("/api/gmail/credentials", { raw: await file.text() });
      setFlash({ ok: true, text: "Arquivo salvo. Agora clique em Conectar Gmail." });
    } catch (e) {
      setFlash({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
    reloadStatus();
  }
  const gmail = status?.gmail;

  return (
    <div className="space-y-5">
      <PageHeader title="Ajustes" help="config" />
      {flash && <Notice tone={flash.ok ? "ok" : "bad"}>{flash.text}</Notice>}

      <section className="panel p-6">
        <SectionTitle icon={<Zap />} title="Busca automática" />
        <Toggle on={s.auto} onChange={(v) => patch({ auto: v })} label="Buscar e preparar vagas sozinho" tip="O TENET procura vagas e prepara currículos no intervalo escolhido abaixo, sem você pedir." />
        <div className="mt-4">
          <Toggle on={s.remoteFirst} onChange={(v) => patch({ remoteFirst: v })} label="Home office primeiro" tip="Procura home office antes de tudo e coloca essas vagas no topo da fila. As presenciais continuam entrando, só que depois." />
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Num label="Repetir a cada (horas)" tip="Intervalo entre uma busca automática e outra." value={s.intervalHours} min={1} max={24} onChange={(v) => patch({ intervalHours: v })} />
          <Num label="Nota mínima para preparar" tip="Só ganha currículo a vaga com esta nota ou mais. Menor traz mais vagas e gasta mais IA." value={s.scoreThreshold} min={0} max={100} onChange={(v) => patch({ scoreThreshold: v })} />
          <Num label="Vagas preparadas por rodada" tip="Máximo de currículos escritos em cada busca." value={s.maxPreparePerCycle} min={1} max={60} onChange={(v) => patch({ maxPreparePerCycle: v })} />
          <Num label="Limite de IA por dia" tip="Quantas vezes o TENET pode chamar a IA por dia. Ao chegar no limite, ele para até amanhã." value={s.dailyAiLimit} min={10} max={1000} onChange={(v) => patch({ dailyAiLimit: v })} />
          <Num label="Meta de envios por dia" tip="A barra de progresso em Para enviar usa este número." value={s.dailyGoal} min={1} max={50} onChange={(v) => patch({ dailyGoal: v })} />
          <Num label="Follow-up depois de (dias)" tip="Sem resposta depois desse tempo, o TENET escreve um segundo e-mail para você revisar." value={s.followupDays} min={3} max={30} onChange={(v) => patch({ followupDays: v })} />
          <Num label="Resumo diário às (hora)" tip="Hora em que aparece a notificação com o resumo do dia." value={s.dailySummaryHour} min={0} max={23} onChange={(v) => patch({ dailySummaryHour: v })} />
          <Field label="Claude para avaliar vagas">
            <select title={"Modelo que avalia\nLê cada anúncio e dá a nota. O Haiku é rápido e gasta pouco."} className="field" value={s.models.score} onChange={(e) => patch({ models: { ...s.models, score: e.target.value } })}>
              <option value="haiku">Haiku, rápido</option>
              <option value="sonnet">Sonnet</option>
            </select>
          </Field>
          <Field label="Claude para escrever">
            <select title={"Modelo que escreve\nEscreve currículos, respostas e e-mails. O Opus capricha mais e gasta mais."} className="field" value={s.models.write} onChange={(e) => patch({ models: { ...s.models, write: e.target.value } })}>
              <option value="sonnet">Sonnet, recomendado</option>
              <option value="haiku">Haiku</option>
              <option value="opus">Opus, mais caprichado</option>
            </select>
          </Field>
        </div>
        <h3 className="mt-7 mb-3 font-semibold">Portais</h3>
        <div className="flex flex-wrap gap-x-7 gap-y-3">
          {Object.entries(s.sources)
            .filter(([k]) => k !== "arbeitnow")
            .map(([k, v]) => (
              <Toggle key={k} on={v} label={SOURCE_LABEL[k] ?? k} tip={`Desligado, o TENET não procura vagas novas em ${SOURCE_LABEL[k] ?? k}.`} onChange={(nv) => patch({ sources: { ...s.sources, [k]: nv } })} />
            ))}
        </div>
        <p className="mt-4 text-sm text-muted">Indeed, CIEE, Senac e Computrabajo bloqueiam robôs. Abra a vaga você mesmo e use o botão da extensão.</p>
      </section>

      <section id="gemini" className="panel p-6">
        <SectionTitle icon={<Sparkles />} title="Gemini" right={<span className="chip">{s.ai.score === "gemini" || s.ai.write === "gemini" ? "em uso" : "desligado"}</span>} />
        <GeminiCard ai={s.ai} patch={(ai) => patch({ ai })} />
      </section>

      <section id="gmail" className="panel p-6">
        <SectionTitle icon={<CheckCircle2 />} title="Gmail" right={<GmailState state={gmail} />} />
        {gmail !== "conectado" && (
          <ol className="mb-5 space-y-3 text-[15px]">
            <Step n={1}>
              Em <a className="text-accent hover:underline" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank">console.cloud.google.com</a>, ative a Gmail API no projeto.
            </Step>
            <Step n={2}>
              Em <a className="text-accent hover:underline" href="https://console.cloud.google.com/auth/audience" target="_blank">Google Auth Platform, Público-alvo</a>: o tipo precisa ser <b>Externo</b> (se estiver Interno, clique em Tornar externo) e o status <b>Em produção</b> (Publicar app).
            </Step>
            <Step n={3}>Em Clientes, crie um ID do cliente OAuth do tipo App para computador e baixe o JSON.</Step>
            <Step n={4}>Envie o arquivo aqui e clique em Conectar.</Step>
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          {gmail !== "conectado" && (
            <label title={"Enviar o arquivo\nEscolha o JSON que você baixou do Google Cloud. Ele fica só neste computador."} className="btn-soft">
              <Upload /> {gmail === "nao_configurado" ? "Enviar credentials.json" : "Trocar arquivo"}
              <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && uploadCreds(e.target.files[0])} />
            </label>
          )}
          {gmail === "desconectado" && (
            <a title={"Conectar Gmail\nAbre o login do Google. O TENET passa a criar rascunhos e a ler as respostas das empresas."} className="btn-primary" href="/api/gmail/auth">
              Conectar Gmail
            </a>
          )}
          {gmail === "conectado" && (
            <button title={"Desconectar\nO TENET para de criar rascunhos e de ler respostas. Nada é apagado do seu Gmail."}
              className="btn-danger"
              onClick={async () => {
                await api("/api/gmail/disconnect", { body: {} });
                reloadStatus();
              }}
            >
              <LogOut /> Desconectar
            </button>
          )}
        </div>
      </section>

      <section id="extensao" className="panel p-6">
        <SectionTitle icon={<Puzzle />} title="Extensão do Chrome" right={<span className={`chip ${ext ? "!text-ok" : "!text-warn"}`}>{ext ? `instalada, v${ext}` : "não encontrada"}</span>} />
        {ext && status?.extension && ext !== status.extension && (
          <Notice>
            O Chrome ainda usa a versão {ext} e já existe a {status.extension}. Abra <code className="chip">chrome://extensions</code>, clique na seta circular do cartão TENET e recarregue as abas de vagas abertas.
          </Notice>
        )}
        <ol className="space-y-3 text-[15px]">
          <Step n={1}>
            No Chrome, abra <code className="chip">chrome://extensions</code> e ligue o Modo do desenvolvedor.
          </Step>
          <Step n={2}>
            Clique em Carregar sem compactação e escolha a pasta <code className="chip !h-auto !whitespace-normal break-all">{status?.extensionPath ?? "extension"}</code>.
          </Step>
          <Step n={3}>Abra este painel no Chrome e entre uma vez no LinkedIn e na Gupy.</Step>
          <Step n={4}>Depois disso ela se atualiza sozinha. Se aparecer um aviso de versão antiga, clique na seta circular do cartão dela em chrome://extensions.</Step>
        </ol>
      </section>
    </div>
  );
}

function SectionTitle({ icon, title, right }: { icon: React.ReactNode; title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <h2 className="font-display flex items-center gap-2.5 text-xl font-semibold [&_svg]:h-5 [&_svg]:w-5 [&_svg]:text-accent">
        {icon}
        {title}
      </h2>
      {right}
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full grad text-sm font-bold">{n}</span>
      <span className="min-w-0 pt-0.5">{children}</span>
    </li>
  );
}

function GmailState({ state }: { state?: string }) {
  const map: Record<string, [string, string]> = {
    conectado: ["conectado", "--ok"],
    desconectado: ["arquivo salvo, falta conectar", "--warn"],
    nao_configurado: ["não configurado", "--warn"],
  };
  const [t, c] = map[state ?? "nao_configurado"] ?? map.nao_configurado;
  return (
    <span className="chip" style={{ color: `var(${c})` }}>
      {t}
    </span>
  );
}

function Num({ label, tip, value, min, max, onChange }: { label: string; tip: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <Field label={label}>
      <input
        className="field"
        type="number"
        title={`${label}\n${tip}`}
        min={min}
        max={max}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = Math.min(max, Math.max(min, Number(v) || min));
          setV(String(n));
          if (n !== value) onChange(n);
        }}
      />
    </Field>
  );
}
