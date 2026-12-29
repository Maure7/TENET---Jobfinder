"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ExternalLink, FileText, Globe, MapPin, Send, SkipForward } from "lucide-react";
import { api, KIND_LABEL, LOCATION_LABEL, placeOf, SOURCE_LABEL, WORKPLACE_LABEL } from "../_components/api";
import { openJobsInChrome, useExtension, usePoll } from "../_components/hooks";
import { AbroadSearch } from "../_components/AbroadSearch";
import { Sequence, sequenceOrder } from "../_components/Sequence";
import { CatLoading, Empty, Notice, PageHeader, ScoreRing, Segmented } from "../_components/ui";

type Kind = "todas" | "ti" | "dev" | "adm";
type Mode = "todas" | "onsite" | "hybrid" | "remote" | "exterior";
const inMode = (j: { workplace: string; locationClass: string | null }, m: Mode) =>
  m === "todas" || (m === "exterior" ? j.locationClass === "remoto_exterior" : j.workplace === m);
const DEV = /desenvolv|developer|programador|software|full.?stack|front.?end|back.?end|mobile|android|\bios\b|web|react|java|python|node|\.net|php|flutter|engenheir[oa] de (software|dados)|dados|data/i;
/** TI de suporte, DEV ou administrativo. A área do currículo separa TI/escritório; o cargo separa DEV de suporte. */
function kindOf(j: { area: string | null; title: string }): Exclude<Kind, "todas"> {
  if (j.area === "Escritorio") return "adm";
  return DEV.test(j.title) ? "dev" : "ti";
}

interface Row {
  id: number;
  title: string;
  company: string;
  city: string;
  country: string;
  workplace: string;
  source: string;
  url: string;
  score: number | null;
  area: string | null;
  reason: string;
  locationClass: string | null;
  salaryAsk: string | null;
  status: string;
  publishedAt: string | null;
}

export default function Fila() {
  const { data, reload } = usePoll<Row[]>("/api/jobs?status=pronta,aberta&order=score&limit=1000", 6000);
  const { data: settings } = usePoll<{ remoteFirst: boolean }>("/api/settings", 0);
  const remoteFirst = settings?.remoteFirst ?? true;
  const ext = useExtension();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [kind, setKind] = useState<Kind>("todas");
  const [mode, setMode] = useState<Mode>("todas");
  const [abroad, setAbroad] = useState(false);
  const all = data ?? [];
  const byKind = all.filter((j) => kind === "todas" || kindOf(j) === kind);
  const rows = sequenceOrder(byKind.filter((j) => inMode(j, mode)), remoteFirst);
  const nKind = (k: Kind) => all.filter((j) => inMode(j, mode) && (k === "todas" || kindOf(j) === k)).length;
  const nMode = (m: Mode) => byKind.filter((j) => inMode(j, m)).length;
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  function open(list: Row[]) {
    openJobsInChrome(list.map((j) => ({ id: j.id, url: j.url })), !!ext);
    if (!ext) for (const j of list.slice(0, 1)) api(`/api/ext/opened`, { body: { jobId: j.id } }).then(reload);
    setSel(new Set());
    setTimeout(reload, 1500);
  }
  async function mark(id: number, status: string) {
    await api(`/api/jobs/${id}`, { method: "PATCH", body: { status } });
    reload();
  }

  const selected = rows.filter((r) => sel.has(r.id));
  if (!data) return <CatLoading text="Farejando a fila…" />;

  return (
    <div>
      <PageHeader title="Para enviar" help="fila" subtitle="O Chrome abre a vaga já preenchida. Você revisa e clica em Enviar.">
        <button title={"Buscar vagas no exterior\nProcura agora vagas home office de desenvolvedor júnior e suporte de TI em portais internacionais. Também abre pesquisas prontas no Indeed."} className="btn-soft" aria-expanded={abroad} onClick={() => setAbroad((v) => !v)}>
          <Globe /> Buscar vagas no exterior
        </button>
        {selected.length > 0 && (
          <button title={"Abrir as marcadas\nAbre cada vaga marcada em uma aba do Chrome, já preenchida. Você revisa e envia uma a uma."} className="btn-soft" onClick={() => open(selected)}>
            Abrir {selected.length} selecionadas
          </button>
        )}
      </PageHeader>

      {abroad && (
        <AbroadSearch
          onClose={() => setAbroad(false)}
          onDone={() => {
            setKind("todas");
            setMode("remote");
            reload();
          }}
        />
      )}

      {!ext && (
        <Notice>
          A extensão não está neste navegador, então só a página da vaga vai abrir. <Link title={"Instalar a extensão\nMostra o passo a passo. É ela que preenche os formulários."} href="/config#extensao" className="font-semibold text-accent hover:underline">Ver como instalar</Link>
        </Notice>
      )}

      <Sequence jobs={rows} remoteFirst={remoteFirst} ext={ext} onChange={reload} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented<Kind>
          value={kind}
          onChange={setKind}
          options={[
            { value: "todas", label: "Todas", count: nKind("todas"), tip: "Mostra as vagas de todas as áreas." },
            { value: "ti", label: "TI / Suporte", count: nKind("ti"), tip: "Suporte, help desk, service desk e infraestrutura." },
            { value: "dev", label: "DEV", count: nKind("dev"), tip: "Programação e dados." },
            { value: "adm", label: "ADM / Escritório", count: nKind("adm"), tip: "Administrativo, recepção e escritório." },
          ]}
        />
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: "todas", label: "Qualquer modalidade", tip: "Mostra tudo. As vagas home office continuam no topo." },
            { value: "remote", label: "Home office", count: nMode("remote"), tip: "Trabalho de casa, no Brasil ou para empresas de fora." },
            { value: "exterior", label: "Exterior", count: nMode("exterior"), tip: "Home office para empresas de outros países que aceitam gente do Brasil." },
            { value: "hybrid", label: "Híbrido", count: nMode("hybrid"), tip: "Alguns dias em casa e outros na empresa." },
            { value: "onsite", label: "Presencial", count: nMode("onsite"), tip: "Todos os dias na empresa." },
          ]}
        />
      </div>

      {!rows.length ? (
        all.length ? (
          <Empty title="Nenhuma vaga com esse filtro" action={<button title={"Limpar filtros\nVolta a mostrar todas as áreas e modalidades."} className="btn-soft" onClick={() => { setKind("todas"); setMode("todas"); }}>Limpar filtros</button>} />
        ) : (
          <Empty title="Fila vazia">A próxima busca automática traz mais vagas.</Empty>
        )
      ) : (
        <ul className="space-y-3">
          {rows.map((j) => {
            const ask = j.salaryAsk ? (JSON.parse(j.salaryAsk) as { text?: string; note?: string; kind?: string }) : null;
            const checked = sel.has(j.id);
            return (
              <li
                key={j.id}
                className={`panel panel-hover flex flex-col gap-4 p-4 md:p-5 lg:flex-row lg:items-center ${j.status === "aberta" ? "opacity-60" : ""} ${checked ? "!border-[var(--a1)]" : ""}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <input type="checkbox" checked={checked} onChange={() => toggle(j.id)} title={"Marcar esta vaga\nMarque várias para abrir todas juntas pelo botão que aparece no topo."} className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--a2)]" aria-label="Selecionar" />
                  <ScoreRing value={j.score} size={52} />
                  <div className="min-w-0">
                    <Link title={"Detalhes da vaga\nMostra atividades, requisitos, o que falta no seu currículo e a sua apresentação."} href={`/vagas/${j.id}`} className="font-display line-clamp-2 text-lg leading-snug font-semibold hover:text-accent">
                      {j.title}
                    </Link>
                    <div className="truncate text-muted">{j.company || "Empresa não informada"}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="chip">
                        <MapPin /> {placeOf(j)}
                      </span>
                      {j.workplace !== "remote" && <span className="chip">{WORKPLACE_LABEL[j.workplace] ?? "—"}</span>}
                      {ask?.kind && KIND_LABEL[ask.kind] && <span className="chip !text-accent" title={`${KIND_LABEL[ask.kind]}\nO TENET percebeu o tipo da vaga e pede um valor compatível com ele.`}>{KIND_LABEL[ask.kind]}</span>}
                      {ask?.text && <span className="chip" title={`Pretensão de ${ask.text}\n${ask.note ? `${ask.note}. ` : ""}É o valor que vai no formulário.`}>{ask.text}</span>}
                      <span className="chip">{{ ti: "TI / Suporte", dev: "DEV", adm: "ADM" }[kindOf(j)]}</span>
                      <span className="chip hidden sm:inline-flex">{SOURCE_LABEL[j.source] ?? j.source}</span>
                      {j.locationClass === "outra_cidade" && <span className="chip">{LOCATION_LABEL[j.locationClass]}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 lg:pl-4">
                  <a className="btn-ghost btn-icon" href={`/api/jobs/${j.id}/pdf`} target="_blank" title={"Ver currículo\nAbre o PDF feito para esta vaga, o mesmo que vai anexado."}>
                    <FileText />
                  </a>
                  <button className="btn-ghost btn-icon" onClick={() => mark(j.id, "arquivada")} title={"Descartar da fila\nTira a vaga da fila e guarda em Vagas em curso, na aba Encerradas."}>
                    <SkipForward />
                  </button>
                  <button className="btn-soft" onClick={() => mark(j.id, "aplicada")} title={"Já enviei\nUse se você se candidatou direto no site. A vaga sai da fila e entra em Vagas em curso."}>
                    <Check /> Enviei
                  </button>
                  <button title={"Abrir e preencher\nAbre a vaga no Chrome e a extensão preenche o formulário. O clique em Enviar continua sendo seu."} className="btn-primary" onClick={() => open([j])}>
                    {j.status === "aberta" ? <ExternalLink /> : <Send />}
                    {j.status === "aberta" ? "Reabrir" : "Abrir"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
