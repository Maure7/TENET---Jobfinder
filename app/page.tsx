"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Mail, Play, RefreshCw, Send, Sparkles } from "lucide-react";
import { api, fmtDate, SOURCE_LABEL } from "./_components/api";
import { useExtension, usePoll } from "./_components/hooks";
import { CatLoading, Notice, Toggle } from "./_components/ui";
import { JumpyCat } from "./_components/CatLogo";
import { Help, HELP } from "./_components/Help";

interface Status {
  name: string;
  example: boolean;
  counts: Record<string, number>;
  appliedToday: number;
  readyEmails: number;
  aiCallsToday: number;
  settings: { auto: boolean; intervalHours: number; dailyAiLimit: number; dailyGoal: number };
  gmail: "nao_configurado" | "desconectado" | "conectado";
  running: boolean;
  step: string;
  lastRunAt: string | null;
  lastReport: {
    collected: Record<string, { found: number; new: number; error?: string }>;
    passedFilter: number;
    scored: number;
    prepared: number;
    errors: string[];
  } | null;
}

export default function Home() {
  const { data: s, reload } = usePoll<Status>("/api/status", 4000);
  const ext = useExtension();
  const [busy, setBusy] = useState(false);
  if (!s) return <CatLoading />;
  const c = s.counts;
  const ready = c.pronta ?? 0;
  const inProcess = (c.em_analise ?? 0) + (c.teste ?? 0) + (c.entrevista ?? 0) + (c.oferta ?? 0);
  const r = s.lastReport;
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

  async function run() {
    setBusy(true);
    await api("/api/run", { body: {} }).catch(() => {});
    await reload();
    setBusy(false);
  }
  async function toggleAuto(v: boolean) {
    await api("/api/settings", { method: "PATCH", body: { auto: v } });
    reload();
  }
  return (
    <div className="space-y-5">
      {/* Herói: a ação principal do dia */}
      {s.example && (
        <Notice>
          Este é o perfil de exemplo, por isso a busca ainda não roda. <Link title={"Preencher o perfil\nAbre o Perfil. Troque os dados do exemplo pelos seus e a busca começa a funcionar."} href="/perfil" className="font-semibold text-accent hover:underline">Colocar os meus dados</Link>
        </Notice>
      )}
      <section className="panel relative px-7 py-8 md:px-10 md:py-10">
        <div className="absolute right-8 bottom-6 hidden text-accent lg:block">
          <JumpyCat size={210} mood={s.running ? "run" : "float"} />
        </div>
        <div className="relative flex items-center gap-2 text-muted">{hello}, {s.name}. <Help id="inicio" content={HELP.inicio} /></div>
        <h1 className="font-display relative mt-2 max-w-[18ch] text-[44px] leading-[1] font-bold md:text-[64px]">
          <span className="grad-text">{ready}</span> {ready === 1 ? "vaga pronta" : "vagas prontas"} para você enviar
        </h1>
        <div className="relative mt-7 flex flex-wrap items-center gap-3">
          <Link title={"Enviar em sequência\nVai para a fila de vagas prontas. Lá as vagas abrem uma por vez, já preenchidas, e a próxima só abre depois que você envia."} href="/fila" className="btn-primary h-13 px-6 text-base">
            <Send /> Enviar em sequência
          </Link>
          <span className="text-muted">
            {s.appliedToday} de {s.settings.dailyGoal} enviadas hoje
          </span>
        </div>
        {!ext && (
          <p className="relative mt-4 text-sm text-faint">
            Sem a extensão no Chrome, a vaga abre mas não é preenchida. <Link title={"Instalar a extensão\nMostra o passo a passo. É a extensão que preenche os formulários no Chrome."} href="/config#extensao" className="text-accent underline-offset-4 hover:underline">Instalar</Link>
          </p>
        )}
      </section>

      {/* Números secundários */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile href="/emails" icon={<Mail />} value={s.readyEmails} label="E-mails prontos" hint={s.gmail === "conectado" ? "no Gmail" : "Gmail desligado"} tip="Apresentações para empresas já escritas. Clique para ler e criar o rascunho no Gmail." />
        <Tile href="/vagas?status=aplicada" value={s.appliedToday} label="Enviadas hoje" hint={`${c.aplicada ?? 0} aguardando`} tip="Candidaturas que você enviou hoje. Clique para ver todas as que esperam resposta." />
        <Tile href="/vagas?status=em_analise,teste,entrevista,oferta" value={inProcess} label="Em processo" hint={`${c.entrevista ?? 0} ${c.entrevista === 1 ? "entrevista" : "entrevistas"}`} highlight={inProcess > 0} tip="Vagas em que a empresa já respondeu: análise, teste, entrevista ou oferta." />
        <Tile href="/vagas?status=descartada_filtro,descartada_nota" value={(c.descartada_filtro ?? 0) + (c.descartada_nota ?? 0)} label="Descartadas" hint="fora do seu perfil" tip="Vagas que o TENET tirou por cargo, lugar, salário ou nota baixa. Clique para ver o motivo de cada uma." />
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* Busca automática */}
        <div className="panel p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Busca automática</h2>
              <p className="mt-1 text-sm text-muted">
                {s.running ? <span className="text-accent">{s.step || "Trabalhando"}…</span> : <>Última rodada {fmtDate(s.lastRunAt)}, repete a cada {s.settings.intervalHours} h</>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Toggle on={s.settings.auto} onChange={toggleAuto} label="Automático" tip={`Ligado, o TENET procura vagas e prepara os currículos sozinho a cada ${s.settings.intervalHours} horas.`} />
              <button title={"Rodar agora\nProcura vagas novas em todos os portais, dá nota e prepara os currículos. Leva alguns minutos e você pode continuar usando o painel."} className="btn-soft" disabled={busy || s.running} onClick={run}>
                {s.running ? <RefreshCw className="animate-spin" /> : <Play />}
                {s.running ? "Rodando" : "Rodar agora"}
              </button>
            </div>
          </div>
          {r ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Funnel tip="Vagas novas com cargo, lugar e salário que servem para você." label="Passaram no filtro" value={r.passedFilter} />
                <Funnel tip="Vagas em que a IA leu o anúncio e deu uma nota de 0 a 100." label="Avaliadas pela IA" value={r.scored} />
                <Funnel tip="Vagas que ganharam currículo próprio e respostas. Estão em Para enviar." label="Preparadas" value={r.prepared} accent />
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {Object.entries(r.collected).map(([src, v]) => (
                  <span key={src} className="chip h-8 px-3" title={v.error ? `${SOURCE_LABEL[src] ?? src} falhou\n${v.error}` : `${SOURCE_LABEL[src] ?? src}\nNa última rodada o portal mostrou ${v.found} vagas e ${v.new} ainda não estavam no TENET.`} style={v.error ? { color: "var(--warn)" } : undefined}>
                    {SOURCE_LABEL[src] ?? src} <b className="text-fg tabular-nums">{v.new}</b> novas
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-muted">A primeira busca começa sozinha logo depois que o TENET liga.</p>
          )}
        </div>

        {/* Checklist de conexões */}
        <div className="panel p-6">
          <h2 className="font-display mb-4 text-xl font-semibold">Conexões</h2>
          <ul className="space-y-2">
            <Check ok={!!ext} label="Extensão do Chrome" action={ext ? undefined : { href: "/config#extensao", text: "Instalar" }} />
            <Check ok={s.gmail === "conectado"} label="Gmail" action={s.gmail === "conectado" ? undefined : { href: "/config#gmail", text: "Conectar" }} />
            <Check ok={s.aiCallsToday < s.settings.dailyAiLimit} label={`IA: ${s.aiCallsToday} de ${s.settings.dailyAiLimit} hoje`} />
          </ul>
          <Link title={"Empresas para contatar\nA IA sugere empresas que combinam com você. Ao aprovar, o TENET escreve sua apresentação para elas."} href="/empresas" className="g2 panel-hover mt-4 flex items-center gap-3 border border-line p-4 [--r:16px]">
            <span className="g2 grid h-10 w-10 place-items-center grad [--r:12px]">
              <Sparkles size={18} />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">Empresas para contatar</span>
              <span className="text-sm text-muted">Aprove sugestões da IA</span>
            </span>
            <ArrowUpRight size={18} className="text-muted" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function Tile({ href, icon, value, label, hint, tip, highlight }: { href: string; icon?: React.ReactNode; value: number; label: string; hint: string; tip: string; highlight?: boolean }) {
  return (
    <Link href={href} title={`${label}\n${tip}`} className="panel panel-hover group block p-5">
      <div className="flex items-start justify-between">
        <span className={`font-display text-[34px] leading-none font-bold tabular-nums ${highlight ? "grad-text" : ""}`}>{value}</span>
        <ArrowUpRight size={18} className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
      </div>
      <div className="mt-3 flex items-center gap-1.5 font-semibold [&_svg]:h-4 [&_svg]:w-4">
        {icon}
        {label}
      </div>
      <div className="text-sm text-muted">{hint}</div>
    </Link>
  );
}

function Funnel({ label, value, accent, tip }: { tip: string; label: string; value: number; accent?: boolean }) {
  return (
    <div title={`${label}\n${tip}`} className="g2 border border-line bg-[var(--glass)] px-4 py-3 [--r:16px] transition-colors hover:border-line-strong">
      <div className={`font-display text-2xl font-bold tabular-nums ${accent ? "grad-text" : ""}`}>{value}</div>
      <div className="text-sm text-muted">{label}</div>
    </div>
  );
}

function Check({ ok, label, action }: { ok: boolean; label: string; action?: { href: string; text: string } }) {
  return (
    <li className="flex h-11 items-center gap-3">
      <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${ok ? "bg-[color-mix(in_oklab,var(--ok)_20%,transparent)] text-ok" : "bg-[color-mix(in_oklab,var(--warn)_18%,transparent)] text-warn"}`}>
        {ok ? "✓" : "!"}
      </span>
      <span className="flex-1">{label}</span>
      {action && (
        <Link title={"Resolver agora\nAbre em Ajustes o passo a passo desta conexão."} href={action.href} className="btn-soft btn-sm">
          {action.text}
        </Link>
      )}
    </li>
  );
}
