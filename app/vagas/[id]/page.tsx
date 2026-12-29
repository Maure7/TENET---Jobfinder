"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { ArrowLeft, Briefcase, Check, ClipboardList, Copy, ExternalLink, Gift, RefreshCw, Send, Sparkles, Star, Wand2 } from "lucide-react";
import { api, fmtDate, LOCATION_LABEL, placeOf, SOURCE_LABEL, STATUS_LABEL, WORKPLACE_LABEL, KIND_LABEL } from "../../_components/api";
import { openJobsInChrome, useExtension, usePoll } from "../../_components/hooks";
import { CatLoading, Notice, ScoreRing, StatusBadge } from "../../_components/ui";
import { Help, HELP } from "../../_components/Help";
import { Interview } from "../../_components/Interview";

interface Gap {
  item: string;
  tipo: "requisito" | "diferencial";
  mensagem: string;
  relacionado: string | null;
}
interface Insights {
  atividades: string[];
  requisitos: string[];
  diferenciais: string[];
  beneficios: string[];
  match: { nivel: number; atende: string[]; pendentes: Gap[] };
}
interface Detail {
  job: {
    id: number; title: string; company: string; city: string; state: string; country: string; workplace: string; contract: string;
    source: string; url: string; status: string; score: number | null; area: string | null; reason: string; lang: string | null;
    locationClass: string | null; salaryText: string; salaryAsk: string | null; resumePdf: string | null; resumeJson: string | null;
    description: string; collectedAt: string; appliedAt: string | null; insights: string | null; confirmedExtras: string | null; interview: string | null;
  };
  events: { id: number; at: string; kind: string; detail: string }[];
}

/** Etapas em que o treino vem antes da comparação do currículo. */
const TALKING = ["em_analise", "teste", "entrevista"];
const STAGES = ["pronta", "aplicada", "em_analise", "teste", "entrevista", "oferta", "reprovada", "arquivada"];

export default function VagaDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, reload } = usePoll<Detail>(`/api/jobs/${id}`, 0);
  const ext = useExtension();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pdfV, setPdfV] = useState(0);
  const asked = useRef(false);

  const j = data?.job;
  const insights: Insights | null = j?.insights ? JSON.parse(j.insights) : null;

  async function act(body: object, key: string) {
    setBusy(key);
    setErr(null);
    try {
      await api(`/api/jobs/${id}`, { method: "PATCH", body });
      await reload();
      if (key !== "status") setPdfV(Date.now());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  // Vaga antiga sem resumo: gera na primeira visita.
  useEffect(() => {
    if (j && !j.insights && j.description && !asked.current) {
      asked.current = true;
      act({ action: "insights" }, "insights");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [j?.id, j?.insights]);

  if (!j) return <CatLoading text="Buscando a vaga…" />;
  const resume = j.resumeJson ? JSON.parse(j.resumeJson) : null;
  const ask = j.salaryAsk ? JSON.parse(j.salaryAsk) : null;

  return (
    <div>
      <div className="mb-3 flex items-center gap-1">
        <Link title={"Voltar\nVolta para a lista de Vagas em curso."} href="/vagas" className="btn-ghost btn-sm -ml-3">
          <ArrowLeft /> Vagas em curso
        </Link>
        <Help id="vaga" content={HELP.vaga} />
      </div>

      {/* Cabeçalho */}
      <header className="mb-6 flex items-start gap-5">
        <ScoreRing value={j.score} size={68} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display max-w-[30ch] text-[30px] leading-[1.1] font-bold text-balance md:text-[36px]">{j.title}</h1>
          <p className="mt-1 text-lg text-muted">{j.company || "Empresa não informada"}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <StatusBadge status={j.status} />
            <span className="chip">{SOURCE_LABEL[j.source] ?? j.source}</span>
            <span className="chip">{placeOf(j)}</span>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button title={"Abrir e preencher\nAbre a vaga no Chrome e a extensão preenche o formulário. O clique em Enviar continua sendo seu."}
              className="btn-primary"
              onClick={() => {
                openJobsInChrome([{ id: j.id, url: j.url }], !!ext);
                setTimeout(reload, 1500);
              }}
            >
              <Send /> Abrir e preencher
            </button>
            <a title={"Anúncio\nAbre a página da vaga no site, só para ler."} className="btn-soft" href={j.url} target="_blank">
              <ExternalLink /> Anúncio
            </a>
            <select title={"Mudar etapa\nRegistre o que a empresa respondeu: em análise, teste, entrevista, oferta ou reprovada."} className="field w-44" value="" onChange={(e) => e.target.value && act({ status: e.target.value }, "status")} aria-label="Mudar etapa">
              <option value="">Mudar etapa</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {err && <Notice tone="bad">{err}</Notice>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          {/* Dados rápidos */}
          <section className="panel grid grid-cols-2 gap-x-6 gap-y-4 p-6 md:grid-cols-4">
            <Info label="Modalidade" value={WORKPLACE_LABEL[j.workplace] ?? "Não informada"} strong />
            <Info label="Local" value={j.locationClass ? LOCATION_LABEL[j.locationClass] ?? placeOf(j) : placeOf(j)} />
            <Info label="Contrato" value={j.contract || "Não informado"} />
            <Info label={ask?.kind && KIND_LABEL[ask.kind] ? `Pretensão, ${KIND_LABEL[ask.kind].toLowerCase()}` : "Pretensão"} value={ask?.text ?? "—"} tip={ask?.note} strong />
            <Info label="Currículo" value={`${j.area === "Escritorio" ? "Escritório" : "TI"}, ${(j.lang ?? "pt").toUpperCase()}`} />
            <Info label="Salário anunciado" value={j.salaryText || "Não informado"} />
            <Info label="Encontrada" value={fmtDate(j.collectedAt)} />
            <Info label="Enviada" value={j.appliedAt ? fmtDate(j.appliedAt) : "Ainda não"} />
            {j.reason && <p className="col-span-full border-t border-line pt-4 text-muted">{j.reason}</p>}
          </section>

          {(TALKING.includes(j.status) || j.interview) && <Interview jobId={j.id} saved={j.interview} onChange={reload} />}

          {/* Match */}
          <MatchCard insights={insights} loading={busy === "insights"} busy={busy} confirmed={j.confirmedExtras ? JSON.parse(j.confirmedExtras) : []} onBoost={(items, save) => act({ action: "boost", items, saveToProfile: save }, "boost")} onRefresh={() => act({ action: "insights" }, "insights")} />

          {/* Descrição em 3 blocos */}
          <section className="grid gap-5 lg:grid-cols-3">
            <ListCard icon={<ClipboardList />} title="Atividades" items={insights?.atividades} loading={!insights} />
            <ListCard icon={<Briefcase />} title="Requisitos" items={insights?.requisitos} loading={!insights} extraTitle="Diferenciais" extra={insights?.diferenciais} />
            <ListCard icon={<Gift />} title="Benefícios" items={insights?.beneficios} loading={!insights} />
          </section>

          {resume?.coverLetter && <CoverLetter text={resume.coverLetter} />}

          <details className="panel group p-6">
            <summary className="cursor-pointer list-none font-semibold text-muted hover:text-fg">Ver descrição original</summary>
            <p className="mt-4 max-h-[420px] overflow-y-auto pr-2 text-[15px] leading-relaxed whitespace-pre-wrap text-muted">{j.description || "Sem descrição."}</p>
          </details>
        </div>

        {/* Lateral: currículo + histórico */}
        <aside className="space-y-5">
          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
              <h2 className="font-semibold">Currículo desta vaga</h2>
              <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => act({ action: "reprepare" }, "reprepare")} title={"Refazer o currículo\nA IA escreve outro currículo e outra apresentação para esta vaga, só com os fatos do seu perfil. Substitui o atual."}>
                <RefreshCw className={busy === "reprepare" ? "animate-spin" : ""} /> Refazer
              </button>
            </div>
            {j.resumePdf ? (
              <iframe key={pdfV} src={`/api/jobs/${j.id}/pdf?v=${pdfV}#view=FitH&toolbar=0`} className="h-[560px] w-full bg-white" title="Currículo" />
            ) : (
              <p className="p-6 text-muted">Ainda não gerado.</p>
            )}
          </section>
          <section className="panel p-5">
            <h2 className="mb-3 font-semibold">Histórico</h2>
            <ol className="relative space-y-3 border-l border-line pl-4">
              {data.events.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full grad" />
                  <div className="text-sm font-medium">{STATUS_LABEL[e.kind] ?? (e.kind === "curriculo" ? "Currículo refeito" : e.kind)}</div>
                  <div className="text-xs text-faint">{fmtDate(e.at)}</div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Info({ label, value, strong, tip }: { label: string; value: string; strong?: boolean; tip?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-0.5 truncate ${strong ? "font-display text-lg font-bold text-accent" : "font-semibold"}`} title={tip ? `${value}\n${tip}.` : value}>
        {value}
      </div>
    </div>
  );
}

function ListCard({ icon, title, items, loading, extraTitle, extra }: { icon: React.ReactNode; title: string; items?: string[]; loading: boolean; extraTitle?: string; extra?: string[] }) {
  return (
    <section className="panel flex flex-col p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold [&_svg]:h-5 [&_svg]:w-5 [&_svg]:text-accent">
        {icon}
        {title}
      </h2>
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-4 animate-pulse rounded-full bg-[var(--glass-strong)]" style={{ width: `${90 - i * 12}%` }} />
          ))}
        </div>
      ) : (
        <>
          <Bullets items={items} />
          {extraTitle && !!extra?.length && (
            <>
              <h3 className="mt-5 mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted">
                <Star size={14} /> {extraTitle}
              </h3>
              <Bullets items={extra} />
            </>
          )}
        </>
      )}
    </section>
  );
}

function Bullets({ items }: { items?: string[] }) {
  if (!items?.length) return <div className="min-h-12 flex-1" />;
  return (
    <ul className="space-y-2 text-[15px] leading-snug">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full grad" />
          <span>{x.replace(/\.$/, "")}</span>
        </li>
      ))}
    </ul>
  );
}

function MatchCard({ insights, loading, busy, confirmed, onBoost, onRefresh }: { insights: Insights | null; loading: boolean; busy: string | null; confirmed: string[]; onBoost: (items: string[], save: boolean) => void; onRefresh: () => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [save, setSave] = useState(false);
  const m = insights?.match;
  const gaps = m?.pendentes ?? [];
  const toggle = (k: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <section className="panel relative overflow-hidden p-6">
      <div className="relative flex flex-wrap items-center gap-5">
        <ScoreRing value={m ? m.nivel : null} size={76} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-bold">Match com seu currículo</h2>
          <p className="text-muted">
            {loading || !m ? "Comparando a vaga com o currículo…" : gaps.length ? `${gaps.length} ${gaps.length === 1 ? "item pendente" : "itens pendentes"}. Marque o que você sabe e gere um currículo novo para esta vaga.` : "Seu currículo cobre tudo que a vaga pede."}
          </p>
        </div>
        <button className="btn-ghost btn-sm" onClick={onRefresh} disabled={!!busy} title={"Comparar de novo\nA IA lê o anúncio e o seu currículo outra vez e atualiza a nota e a lista do que falta."}>
          <RefreshCw className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {m && (
        <div className="relative mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-muted">Pendente no currículo</h3>
            {gaps.length ? (
              <ul className="space-y-2">
                {gaps.map((g) => {
                  const on = picked.has(g.item);
                  return (
                    <li key={g.item}>
                      <button title={"Você sabe isso?\nMarque só se for verdade. O item entra no currículo novo desta vaga."}
                        onClick={() => toggle(g.item)}
                        className={`g2 flex w-full cursor-pointer items-start gap-3 border p-3 text-left transition-colors [--r:14px] ${on ? "border-[var(--a1)] bg-[color-mix(in_oklab,var(--a1)_12%,transparent)]" : "border-line hover:border-[var(--line-strong)] hover:bg-[var(--glass-strong)]"}`}
                      >
                        <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on ? "grad border-transparent" : "border-[var(--line-strong)]"}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {g.mensagem}
                            {g.tipo === "diferencial" && <span className="ml-2 text-xs font-medium text-faint">diferencial</span>}
                          </span>
                          {g.relacionado && <span className="text-sm text-muted">Você tem {g.relacionado}.</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted">Nada pendente.</p>
            )}
            {gaps.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button title={"Gerar currículo novo\nRefaz o currículo desta vaga incluindo o que você marcou. Os das outras vagas não mudam."} className="btn-primary" disabled={!picked.size || !!busy} onClick={() => onBoost([...picked], save)}>
                  {busy === "boost" ? <RefreshCw className="animate-spin" /> : <Wand2 />}
                  {busy === "boost" ? "Gerando currículo…" : picked.size ? `Gerar currículo com ${picked.size} ${picked.size === 1 ? "item" : "itens"}` : "Marque o que você sabe"}
                </button>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-muted hover:text-fg">
                  <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="h-4 w-4 accent-[var(--a2)]" />
                  Guardar no meu perfil
                </label>
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-muted">Já atende</h3>
            <ul className="space-y-2">
              {m.atende.map((a, i) => (
                <li key={i} className="flex gap-2.5 text-[15px]">
                  <Check size={18} className="mt-0.5 shrink-0 text-ok" />
                  <span>{a.replace(/\.$/, "")}</span>
                </li>
              ))}
            </ul>
            {confirmed.length > 0 && (
              <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                <Sparkles size={15} className="text-accent" /> Adicionado por você: {confirmed.join(", ")}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CoverLetter({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="panel p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">Sua apresentação</h2>
        <button title={"Copiar\nCopia a apresentação para você colar no site da vaga."}
          className="btn-ghost btn-sm"
          onClick={() => {
            navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <p className="max-w-[72ch] text-[16px] leading-relaxed">{text}</p>
    </section>
  );
}
