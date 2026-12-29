"use client";

import { useState } from "react";
import { Check, ExternalLink, Globe, Mail, RefreshCw, Sparkles, Star, X } from "lucide-react";
import { api } from "../_components/api";
import { usePoll } from "../_components/hooks";
import { Empty, Notice, PageHeader, Segmented } from "../_components/ui";
import { matchesPlace, parsePlace } from "@/lib/places";
import { PlaceFilter } from "../_components/PlaceFilter";
import { Following } from "../_components/Following";

interface Company {
  id: number; name: string; website: string; country: string; region: string; why: string; careers_url: string;
  contact_email: string; contact_source: string; status: string; followed: number;
}

const LABEL: Record<string, string> = {
  sugerida: "Sugeridas", aprovada: "Buscando contato", sem_contato: "Sem e-mail", contatada: "E-mail pronto", respondeu: "Responderam", rejeitada: "Rejeitadas", todas: "Todas",
};
const TAB_TIP: Record<string, string> = {
  sugerida: "A IA sugeriu e você ainda não decidiu.", sem_contato: "Não publicam e-mail de RH. Candidate-se pelo site delas.", contatada: "A apresentação já foi escrita e está em E-mails.", respondeu: "Responderam ao seu e-mail.", rejeitada: "Você recusou. Não voltam a ser sugeridas.", todas: "Todas as empresas, em qualquer situação.",
};
type Tab = "sugerida" | "sem_contato" | "contatada" | "respondeu" | "rejeitada" | "todas";

export default function Empresas() {
  const [view, setView] = useState<"seguindo" | "sugestoes">("seguindo");
  return (
    <div>
      <PageHeader
        title="Empresas"
        help="empresas"
        subtitle={view === "seguindo" ? "O TENET olha todo dia as vagas das empresas que você segue e destaca as que combinam com você." : "A IA sugere, você aprova. Ao aprovar, o TENET procura o e-mail de RH no site oficial e escreve sua apresentação."}
      >
        <Segmented value={view} onChange={setView} options={[{ value: "seguindo", label: "Seguindo", tip: "Empresas que o TENET acompanha: ele olha as vagas delas todo dia." }, { value: "sugestoes", label: "Sugestões da IA", tip: "Empresas para você se apresentar por e-mail, mesmo sem vaga aberta." }]} />
      </PageHeader>
      {view === "seguindo" ? <Following /> : <Suggestions />}
    </div>
  );
}

function Suggestions() {
  const { data, reload } = usePoll<{ companies: Company[]; regions: string[] }>("/api/companies", 8000);
  const [region, setRegion] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("sugerida");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const all = data?.companies ?? [];
  const [place, setPlace] = useState("");
  const here = all.filter((c) => matchesPlace(parsePlace(c.country, c.region), place));
  // Quem está com busca em andamento continua à vista em Sugeridas.
  const inTab = (c: Company, t: Tab) => t === "todas" || (c.followed && c.status === "sugerida" ? false : c.status === t) || (t === "sugerida" && c.status === "aprovada");
  const list = here.filter((c) => inTab(c, tab));

  async function suggest() {
    setBusy("suggest");
    setMsg(null);
    try {
      const r = await api<{ added: number }>("/api/companies/suggest", { body: { region: region || data?.regions[0], count: 10 } });
      setMsg({ ok: true, text: `${r.added} empresas novas sugeridas.` });
      setTab("sugerida");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
    setBusy(null);
    reload();
  }
  async function act(c: Company, body: { action: string; email?: string }) {
    setBusy(`c${c.id}`);
    setMsg(null);
    try {
      const r = await api<{ company: Company }>(`/api/companies/${c.id}`, { body });
      if (body.action === "follow") {
        setMsg({ ok: true, text: `Seguindo ${c.name}. As vagas dela aparecem em Seguindo.` });
        setBusy(null);
        return reload();
      }
      const st = r.company?.status;
      if (st === "contatada") {
        setMsg({ ok: true, text: `${c.name}: e-mail escrito para ${r.company.contact_email}. Está na aba E-mails.`, link: "/emails" });
      } else if (st === "sem_contato") {
        setMsg({ ok: false, text: `${c.name} não publica e-mail de RH no site. Foi para "Sem e-mail": candidate-se pela página de carreiras ou informe um e-mail que você encontrou.` });
        setTab("sem_contato");
      }
    } catch (e) {
      setMsg({ ok: false, text: `${c.name}: ${e instanceof Error ? e.message : String(e)}` });
    }
    setBusy(null);
    reload();
  }

  return (
    <div>
      <section className="panel mb-5 flex flex-wrap items-end gap-3 p-5">
        <label className="min-w-64 flex-1">
          <span className="mb-1.5 block text-sm font-medium text-muted">Região</span>
          <select title={"Região\nOnde a IA deve procurar empresas para sugerir."} className="field" value={region} onChange={(e) => setRegion(e.target.value)}>
            {(data?.regions ?? []).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <button title={"Sugerir empresas\nA IA procura 10 empresas nesta região que contratam para as suas áreas. Você decide quais aprovar."} className="btn-primary" disabled={busy === "suggest"} onClick={suggest}>
          {busy === "suggest" ? <RefreshCw className="animate-spin" /> : <Sparkles />}
          {busy === "suggest" ? "Procurando empresas…" : "Sugerir 10 empresas"}
        </button>
      </section>

      {msg && (
        <Notice tone={msg.ok ? "ok" : "info"}>
          {msg.text}{" "}
          {msg.link && (
            <a href={msg.link} className="font-semibold text-accent hover:underline">
              Abrir E-mails
            </a>
          )}
        </Notice>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={(["sugerida", "sem_contato", "contatada", "respondeu", "rejeitada", "todas"] as Tab[]).map((t) => ({ value: t, label: LABEL[t], count: here.filter((c) => inTab(c, t)).length, tip: TAB_TIP[t] }))}
        />
        <PlaceFilter places={all.map((c) => parsePlace(c.country, c.region))} value={place} onChange={setPlace} />
      </div>

      {!list.length ? (
        <Empty title={place ? "Nenhuma empresa desta localidade nesta aba" : "Nada aqui ainda"}>{place ? "Troque a aba ou a localidade." : "Escolha uma região e peça sugestões."}</Empty>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((c) => (
            <CompanyCard key={c.id} c={c} busy={busy === `c${c.id}`} act={act} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CompanyCard({ c, busy, act }: { c: Company; busy: boolean; act: (c: Company, b: { action: string; email?: string }) => void }) {
  const [email, setEmail] = useState("");
  const url = c.website.startsWith("http") ? c.website : `https://${c.website}`;
  return (
    <li className="panel panel-hover flex flex-col p-5">
      <div className="flex items-start gap-4">
        <span className="g2 grid h-12 w-12 shrink-0 place-items-center grad font-display text-xl font-bold [--r:14px]">{c.name[0]}</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display truncate text-lg font-semibold">{c.name}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className="chip">{[parsePlace(c.country, c.region).city, c.country].filter(Boolean).join(", ")}</span>
            <a title={"Site da empresa\nAbre o site oficial em outra aba."} href={url} target="_blank" className="chip hover:text-fg">
              <Globe /> site
            </a>
          </div>
        </div>
      </div>
      <p className="mt-4 flex-1 text-[15px] leading-relaxed text-muted">{c.why}</p>
      {!c.followed && c.status !== "rejeitada" && (
        <button title={"Seguir as vagas\nO TENET passa a olhar a página de vagas desta empresa todo dia e avisa as que combinam com você."} className="btn-ghost mt-3 self-start" disabled={busy} onClick={() => act(c, { action: "follow" })}>
          <Star /> Seguir as vagas
        </button>
      )}

      {c.contact_email && (
        <p className="mt-3 flex items-center gap-2 text-sm">
          <Mail size={15} className="text-accent" /> {c.contact_email}
        </p>
      )}

      {c.status === "aprovada" && !busy && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <RefreshCw size={15} className="animate-spin" /> Procurando contato e escrevendo o e-mail…
        </p>
      )}

      {(c.status === "sugerida" || (c.status === "aprovada" && busy)) && (
        <div className="mt-4 flex gap-2">
          <button title={"Aprovar\nO TENET procura o e-mail de RH publicado no site e escreve sua apresentação. Ela fica em E-mails e nada é enviado."} className="btn-primary flex-1" disabled={busy} onClick={() => act(c, { action: "approve" })}>
            {busy ? <RefreshCw className="animate-spin" /> : <Check />} {busy ? "Procurando contato…" : "Aprovar"}
          </button>
          <button title={"Rejeitar\nTira a empresa da lista e a IA não sugere mais."} className="btn-soft" disabled={busy} onClick={() => act(c, { action: "reject" })}>
            <X /> Rejeitar
          </button>
        </div>
      )}

      {c.status === "sem_contato" && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted">Sem e-mail de RH publicado no site.</p>
          {c.careers_url && (
            <a className="btn-primary w-full" href={c.careers_url} target="_blank" title={"Página de carreiras\nAbre as vagas no site da empresa para você se candidatar lá."}>
              <ExternalLink /> Candidatar na página de carreiras
            </a>
          )}
          <div className="flex gap-2">
            <input className="field" placeholder="Achou um e-mail de RH? Cole aqui" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn-soft" disabled={!email.includes("@") || busy} onClick={() => act(c, { action: "draft", email })} title={"Escrever\nEscreve sua apresentação para o e-mail que você colou e anexa o currículo. Fica em E-mails para você revisar."}>
              {busy ? <RefreshCw className="animate-spin" /> : "Escrever"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
