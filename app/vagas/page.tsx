"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { api, fmtDate, placeOf, SOURCE_LABEL, STATUS_LABEL, WORKPLACE_LABEL } from "../_components/api";
import { usePoll } from "../_components/hooks";
import { CatLoading, Empty, PageHeader, ScoreRing, Segmented, StatusBadge } from "../_components/ui";

interface Row {
  id: number;
  title: string;
  company: string;
  city: string;
  country: string;
  workplace: string;
  source: string;
  status: string;
  score: number | null;
  collectedAt: string;
  appliedAt: string | null;
  stageUpdatedAt: string | null;
}

const GROUPS = [
  { value: "aplicada,em_analise,teste,entrevista,oferta", label: "Em andamento", keys: ["aplicada", "em_analise", "teste", "entrevista", "oferta"], tip: "Vagas que você já enviou e ainda não terminaram." },
  { value: "pronta,aberta", label: "Na fila", keys: ["pronta", "aberta"], tip: "Prontas para enviar. São as mesmas de Para enviar." },
  { value: "reprovada,arquivada", label: "Encerradas", keys: ["reprovada", "arquivada"], tip: "A empresa recusou, a vaga fechou ou você descartou." },
  { value: "descartada_filtro,descartada_nota", label: "Descartadas", keys: ["descartada_filtro", "descartada_nota"], tip: "O TENET tirou por cargo, lugar, salário ou nota baixa." },
  { value: "", label: "Todas", keys: [] as string[], tip: "Tudo o que o TENET já encontrou." },
];

const MANUAL = ["pronta", "aplicada", "em_analise", "teste", "entrevista", "oferta", "reprovada", "arquivada"];

export default function Vagas() {
  const [status, setStatus] = useState(GROUPS[0].value);
  const [source, setSource] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("status");
    if (s !== null) setStatus(s);
  }, []);
  const qs = useMemo(() => new URLSearchParams({ status, source, q, limit: "500" }).toString(), [status, source, q]);
  const { data, reload } = usePoll<Row[]>(`/api/jobs?${qs}`, 10000);
  const { data: st } = usePoll<{ counts: Record<string, number> }>("/api/status", 15000);
  const rows = data ?? [];
  const count = (keys: string[]) => (keys.length ? keys.reduce((a, k) => a + (st?.counts[k] ?? 0), 0) : Object.values(st?.counts ?? {}).reduce((a, b) => a + b, 0));
  const options = GROUPS.map((g) => ({ value: g.value, label: g.label, count: count(g.keys), tip: g.tip }));
  if (!options.some((o) => o.value === status)) options.push({ value: status, label: "Filtro do link", count: rows.length, tip: "Etapas escolhidas pelo botão que trouxe você até aqui." });

  async function change(id: number, s: string) {
    await api(`/api/jobs/${id}`, { method: "PATCH", body: { status: s } });
    reload();
  }

  return (
    <div>
      <PageHeader title="Vagas em curso" help="vagas" subtitle="Acompanhe cada candidatura. As etapas mudam sozinhas quando a empresa responde no Gmail." />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented value={status} options={options} onChange={setStatus} />
        <div className="ml-auto flex w-full gap-2 sm:w-auto">
          <select title={"Portal\nMostra só as vagas que vieram do site escolhido."} className="field w-44" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Portal">
            <option value="">Todos os portais</option>
            {Object.entries(SOURCE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <div className="relative flex-1 sm:w-64">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
            <input className="field pl-10" placeholder="Cargo ou empresa" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {!data ? (
        <CatLoading />
      ) : !rows.length ? (
        <Empty title="Nenhuma vaga aqui">Troque o filtro ou a busca.</Empty>
      ) : (
        <div className="panel overflow-hidden">
          <div className="hidden grid-cols-[56px_minmax(0,2.2fr)_minmax(0,1.2fr)_110px_170px_90px] gap-4 border-b border-line px-5 py-3 text-sm text-faint lg:grid">
            <span>Nota</span>
            <span>Vaga</span>
            <span>Local</span>
            <span>Portal</span>
            <span>Etapa</span>
            <span className="text-right">Atualizada</span>
          </div>
          <ul>
            {rows.map((j) => (
              <li
                key={j.id}
                className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 transition-colors last:border-0 hover:bg-[var(--glass-strong)] lg:grid-cols-[56px_minmax(0,2.2fr)_minmax(0,1.2fr)_110px_170px_90px]"
              >
                <ScoreRing value={j.score} size={44} />
                <Link title={"Detalhes da vaga\nMostra o anúncio, o currículo enviado, o histórico e o treino de entrevista."} href={`/vagas/${j.id}`} className="group min-w-0">
                  <span className="block truncate font-semibold group-hover:text-accent">{j.title}</span>
                  <span className="block truncate text-sm text-muted">{j.company || "Empresa não informada"}</span>
                </Link>
                <div className="col-start-2 min-w-0 text-sm lg:col-start-auto">
                  <span className="block truncate">{placeOf(j)}</span>
                  <span className="text-muted">{WORKPLACE_LABEL[j.workplace] ?? "—"}</span>
                </div>
                <span className="col-start-2 text-sm text-muted lg:col-start-auto">{SOURCE_LABEL[j.source] ?? j.source}</span>
                <div className="col-start-2 lg:col-start-auto">
                  {j.status.startsWith("descartada") ? (
                    <StatusBadge status={j.status} />
                  ) : (
                    <select title={"Etapa\nMude quando a empresa responder. Com o Gmail conectado, o TENET muda sozinho ao ler a resposta."} className="field h-9 w-full text-sm" value={j.status} onChange={(e) => change(j.id, e.target.value)} aria-label="Etapa">
                      {[j.status, ...MANUAL.filter((m) => m !== j.status)].map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s] ?? s}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <span className="col-start-2 text-sm text-faint lg:col-start-auto lg:text-right">{fmtDate(j.stageUpdatedAt ?? j.appliedAt ?? j.collectedAt).split(" ")[0]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
