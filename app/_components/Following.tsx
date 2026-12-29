"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, FileText, Mail, Plus, RefreshCw, Sparkles, Star, StarOff } from "lucide-react";
import { api, fmtDate, placeOf, STATUS_LABEL, WORKPLACE_LABEL } from "./api";
import { usePoll } from "./hooks";
import { Empty, Notice, ScoreRing } from "./ui";

interface FJob { id: number; title: string; city: string; country: string; workplace: string; status: string; score: number | null; reason: string; url: string }
interface FCompany {
  id: number; name: string; website: string; careers_url: string; contact_email: string; status: string;
  board: string; checked_at: string | null; check_error: string; jobs: FJob[];
}
type Run = { started: boolean; reason?: string } | null;
type Msg = { tone: "ok" | "info" | "bad"; text: string } | null;

const BUSY_RUN = "Outra busca está rodando. Espere ela terminar e clique em Buscar vagas.";
const PREPARED = ["pronta", "aberta", "aplicada", "em_analise", "teste", "entrevista", "oferta"];

/** Empresas que você segue: todas as vagas abertas, com as que combinam na frente. */
export function Following() {
  const { data, reload } = usePoll<{ companies: FCompany[]; threshold: number }>("/api/companies/followed", 5000);
  const { data: st } = usePoll<{ running: boolean; step: string }>("/api/status", 3000);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const min = data?.threshold ?? 60;
  const fits = (j: FJob) => j.score != null && j.score >= min;
  const list = [...(data?.companies ?? [])].sort((a, b) => b.jobs.filter(fits).length - a.jobs.filter(fits).length);
  const total = list.reduce((n, c) => n + c.jobs.filter(fits).length, 0);

  async function run(key: string, fn: () => Promise<Msg>) {
    setBusy(key);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : String(e) });
    }
    setBusy(null);
    reload();
  }
  const started = (r: Run, text: string): Msg => (r?.started ? { tone: "ok", text } : { tone: "info", text: BUSY_RUN });

  const add = () =>
    run("add", async () => {
      const r = await api<{ company: { name: string }; found: boolean; run: Run }>("/api/companies", { body: { name, link } });
      setName("");
      setLink("");
      if (!r.found) return { tone: "info", text: `${r.company.name} está na lista, mas não achei onde ela publica vagas. Cole o link da página de vagas no cartão dela.` };
      return started(r.run, `Seguindo ${r.company.name}. Buscando as vagas dela agora.`);
    });
  const act = (c: FCompany, action: string, extra: object = {}) =>
    run(`${action}${c.id}`, async () => {
      const r = await api<{ started?: boolean; run?: Run; company?: { status: string; contact_email: string } }>(`/api/companies/${c.id}`, { body: { action, ...extra } });
      if (action === "jobs") return started(r as Run, `Buscando as vagas de ${c.name}.`);
      if (action === "link") return started(r.run ?? null, `Página de vagas salva. Buscando as vagas de ${c.name}.`);
      if (action === "unfollow") return { tone: "info", text: `Você deixou de seguir ${c.name}. Ela continua em Todas.` };
      if (r.company?.status === "contatada") return { tone: "ok", text: `E-mail para ${c.name} escrito para ${r.company.contact_email}. Está na aba E-mails, para você revisar.` };
      return { tone: "info", text: `${c.name} não publica e-mail de RH ou de contato no site. Use a página de vagas.` };
    });
  const prepare = (j: FJob) =>
    run(`p${j.id}`, async () => {
      await api(`/api/jobs/${j.id}`, { method: "PATCH", body: { action: "reprepare" } });
      return { tone: "ok", text: `Currículo pronto para "${j.title}". A vaga está em Para enviar.` };
    });

  return (
    <>
      <form
        className="panel mb-5 flex flex-wrap items-end gap-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="min-w-52 flex-1">
          <span className="mb-1.5 block text-sm font-medium text-muted">Empresa</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da empresa" />
        </label>
        <label className="min-w-64 flex-[1.4]">
          <span className="mb-1.5 block text-sm font-medium text-muted">Site ou página de vagas (ajuda a achar)</span>
          <input className="field" value={link} onChange={(e) => setLink(e.target.value)} placeholder="empresa.com.br/carreiras" />
        </label>
        <button title={"Seguir empresa\nO TENET encontra a página de vagas dela e passa a olhar todo dia."} className="btn-primary" disabled={name.trim().length < 2 || !!busy}>
          {busy === "add" ? <RefreshCw className="animate-spin" /> : <Plus />} {busy === "add" ? "Procurando a página de vagas" : "Seguir empresa"}
        </button>
      </form>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted">
          {list.length} empresas, <strong className="text-fg">{total}</strong> {total === 1 ? "vaga combina" : "vagas combinam"} com você.
          {st?.running && <span className="ml-2 text-accent">{st.step || "Buscando"}…</span>}
        </p>
        <button
          title={"Buscar em todas\nOlha agora as vagas de todas as empresas que você segue, sem esperar a busca automática."}
          className="btn-soft"
          disabled={!list.length || !!st?.running || !!busy}
          onClick={() => run("all", async () => started(await api<Run>("/api/companies/followed", { method: "POST" }), "Buscando vagas em todas as empresas."))}
        >
          <RefreshCw className={st?.running ? "animate-spin" : ""} /> Buscar em todas
        </button>
      </div>

      {data && !list.length ? (
        <Empty title="Você ainda não segue nenhuma empresa">Escreva o nome de uma empresa acima. O TENET olha as vagas dela todo dia.</Empty>
      ) : (
        <ul className="grid gap-4">
          {list.map((c) => (
            <Card key={c.id} c={c} fits={fits} busy={busy} running={!!st?.running} act={act} prepare={prepare} />
          ))}
        </ul>
      )}
    </>
  );
}

function Card({
  c, fits, busy, running, act, prepare,
}: {
  c: FCompany; fits: (j: FJob) => boolean; busy: string | null; running: boolean;
  act: (c: FCompany, action: string, extra?: object) => void; prepare: (j: FJob) => void;
}) {
  const [all, setAll] = useState(false);
  const [link, setLink] = useState("");
  const good = c.jobs.filter(fits);
  const shown = all ? [...good, ...c.jobs.filter((j) => !fits(j))] : good;
  const rest = c.jobs.length - good.length;
  const page = c.careers_url || c.website;
  return (
    <li className="panel p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-52 flex-1">
          <h2 className="font-display text-lg font-semibold">{c.name}</h2>
          <p className="mt-0.5 text-sm text-muted">
            {c.checked_at ? `${c.jobs.length} ${c.jobs.length === 1 ? "vaga aberta" : "vagas abertas"}, visto em ${fmtDate(c.checked_at)}` : "Ainda não busquei as vagas"}
          </p>
        </div>
        <button title={"Buscar vagas\nOlha agora as vagas só desta empresa e dá nota às novas."} className="btn-soft" disabled={running || !!busy || !c.board} onClick={() => act(c, "jobs")}>
          <RefreshCw /> Buscar vagas
        </button>
        {c.status === "contatada" || c.status === "respondeu" ? (
          <Link title={"Ver o e-mail\nAbre E-mails, onde está a apresentação escrita para esta empresa."} href="/emails" className="btn-soft">
            <Mail /> Ver e-mail
          </Link>
        ) : (
          <button title={"Escrever apresentação\nProcura o e-mail de RH que a empresa publica no site e escreve sua apresentação. Nada é enviado."} className="btn-soft" disabled={!!busy} onClick={() => act(c, "approve")}>
            {busy === `approve${c.id}` ? <RefreshCw className="animate-spin" /> : <Mail />} {busy === `approve${c.id}` ? "Procurando e-mail" : "Escrever e-mail"}
          </button>
        )}
        {page && (
          <a title={"Página de vagas\nAbre a lista de vagas no site da empresa."} aria-label={`Abrir a página de vagas de ${c.name}`} href={page} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-icon">
            <ExternalLink />
          </a>
        )}
        <button title={"Deixar de seguir\nO TENET para de olhar as vagas desta empresa. As que já achou continuam salvas."} aria-label={`Deixar de seguir ${c.name}`} className="btn-ghost btn-icon" disabled={!!busy} onClick={() => act(c, "unfollow")}>
          <StarOff />
        </button>
      </div>

      {(c.check_error || !c.board) && (
        <div className="mt-4 [&>*]:mb-0">
          <Notice tone={c.board ? "bad" : "info"}>{c.board ? `A última busca falhou: ${c.check_error}` : "Não achei onde esta empresa publica vagas."}</Notice>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              act(c, "link", { link });
            }}
          >
            <input className="field" aria-label="Link da página de vagas" placeholder="Cole o link da página de vagas" value={link} onChange={(e) => setLink(e.target.value)} />
            <button title={"Usar este link\nDiz ao TENET onde ficam as vagas desta empresa quando ele não achou sozinho."} className="btn-soft" disabled={!link.includes(".") || !!busy}>
              {busy === `link${c.id}` ? <RefreshCw className="animate-spin" /> : "Usar link"}
            </button>
          </form>
        </div>
      )}

      {shown.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {shown.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-3 py-3">
              <ScoreRing value={j.score} size={40} />
              <div className="min-w-52 flex-1">
                <Link title={"Detalhes da vaga\nMostra requisitos, benefícios e o que falta no seu currículo."} href={`/vagas/${j.id}`} className="font-medium hover:text-accent">
                  {j.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {fits(j) && (
                    <span className="chip text-accent">
                      <Star /> Combina com você
                    </span>
                  )}
                  <span className="chip">{placeOf(j)}</span>
                  {j.workplace !== "unknown" && j.workplace !== "remote" && <span className="chip">{WORKPLACE_LABEL[j.workplace]}</span>}
                  {!fits(j) && <span className="text-sm text-muted">{j.status === "avaliar" ? "Esperando a nota da IA" : j.reason}</span>}
                </div>
              </div>
              {PREPARED.includes(j.status) ? (
                <Link title={"Vaga pronta\nJá tem currículo e respostas. Abre a página da vaga para você enviar."} href={`/vagas/${j.id}`} className="btn-soft">
                  <FileText /> {STATUS_LABEL[j.status]}
                </Link>
              ) : (
                <button title={"Preparar mesmo assim\nA IA escreve o currículo e as respostas desta vaga, mesmo com nota baixa. Ela vai para Para enviar."} className="btn-soft" disabled={!!busy || j.status === "avaliar" || j.status === "preparar"} onClick={() => prepare(j)}>
                  {busy === `p${j.id}` ? <RefreshCw className="animate-spin" /> : <Sparkles />} {busy === `p${j.id}` ? "Escrevendo currículo" : fits(j) ? "Preparar currículo" : "Preparar mesmo assim"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && (
        <button title={"Vagas que não combinam\nMostra ou esconde as vagas que o TENET achou fora do seu perfil."} aria-expanded={all} className="btn-ghost mt-2" onClick={() => setAll((v) => !v)}>
          {all ? "Mostrar só as que combinam" : `Ver ${good.length ? "as outras" : "as"} ${rest} vagas`}
        </button>
      )}
    </li>
  );
}
