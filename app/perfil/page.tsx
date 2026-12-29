"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Code2, Save } from "lucide-react";
import { api } from "../_components/api";
import { usePoll } from "../_components/hooks";
import { JumpyCat } from "../_components/CatLogo";
import { CatLoading, Notice, PageHeader } from "../_components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
type P = Record<string, any>;
type Portal = { id: string; name: string; url: string; what: string; sent: number; active: number };

/** Perfil: fonte de currículos, respostas e e-mails. O texto de apresentação é o padrão da escrita do TENET. */
export default function Perfil() {
  const [p, setP] = useState<P | null>(null);
  const [raw, setRaw] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  const { data: portals } = usePoll<Portal[]>("/api/portals", 0);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api<P>("/api/profile").then((x) => {
      setP(x);
      setRaw(JSON.stringify(x, null, 2));
    });
  }, []);

  async function save(next: P) {
    try {
      await api("/api/profile", { method: "PUT", body: next });
      setP(next);
      setRaw(JSON.stringify(next, null, 2));
      setMsg({ ok: true, text: "Perfil salvo. Os próximos currículos, respostas e e-mails já usam os dados novos." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  }

  if (!p) return <CatLoading />;
  const modelo: string = p.apresentacao?.modelo ?? "";
  const words = modelo.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div>
      <PageHeader title="Perfil" help="perfil" subtitle="Seus dados ficam só neste computador. CPF, RG e endereço nunca vão para a IA.">
        <button title={"Editar todos os dados\nAbre o perfil completo em texto: contato, formação, experiências, cidades de busca e pretensão salarial."} className="btn-soft" onClick={() => setShowRaw(!showRaw)}>
          <Code2 /> {showRaw ? "Fechar JSON" : "Editar JSON"}
        </button>
      </PageHeader>
      {msg && <Notice tone={msg.ok ? "ok" : "bad"}>{msg.text}</Notice>}

      {showRaw ? (
        <section className="panel p-5">
          <textarea className="field min-h-[65vh] font-mono text-[13px]" spellCheck={false} value={raw} onChange={(e) => setRaw(e.target.value)} />
          <button title={"Salvar\nConfere o formato e guarda neste computador. Se algo estiver errado, avisa e não salva."}
            className="btn-primary mt-3"
            onClick={() => {
              try {
                save(JSON.parse(raw));
              } catch (e) {
                setMsg({ ok: false, text: `JSON inválido: ${e instanceof Error ? e.message : e}` });
              }
            }}
          >
            <Save /> Salvar JSON
          </button>
        </section>
      ) : (
        <>
        <section className="panel mb-5 p-6">
          <h2 className="font-display text-xl font-semibold">Acompanhar nos portais</h2>
          <p className="mt-1 text-muted">Abra a página de candidaturas de cada site. Entre com a sua conta se ele pedir.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(portals ?? []).map((x) => (
              <li key={x.id}>
                <a href={x.url} target="_blank" rel="noopener noreferrer" title={`${x.name}\n${x.what}`} className="g2 panel-hover flex h-full items-center gap-3 border border-line p-3.5 [--r:16px]">
                  <span className="g2 grid h-11 w-11 shrink-0 place-items-center grad font-display text-lg font-bold [--r:13px]">{x.name[0]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{x.name}</span>
                    <span className="block text-sm text-muted">{x.sent ? `${x.sent} ${x.sent === 1 ? "enviada" : "enviadas"}, ${x.active} em andamento` : "Nenhuma enviada pelo TENET"}</span>
                  </span>
                  <ArrowUpRight size={18} className="shrink-0 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        </section>
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <section className="panel p-6">
            <div className="flex items-center gap-4">
              <span className="g2 grid h-16 w-16 place-items-center grad [--r:18px]">
                <JumpyCat size={46} mood="still" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-xl leading-tight font-bold">{p.pessoal?.nome_completo}</h2>
                <p className="text-muted">
                  {p.endereco?.cidade}, {p.endereco?.estado}
                </p>
              </div>
            </div>
            <dl className="mt-6 space-y-4 text-[15px]">
              <Item label="Contato" value={[p.contato?.email, p.contato?.telefone]} />
              <Item label="Formação" value={[p.formacao?.[0]?.curso, `${p.formacao?.[0]?.semestre_atual ?? ""}, ${p.formacao?.[0]?.instituicao ?? ""}`]} />
              <Item label="Experiência" value={(p.experiencias ?? []).map((e: P) => `${e.cargo}, ${e.empresa}`)} />
              <Item label="Idiomas" value={(p.idiomas ?? []).map((i: P) => `${i.idioma}: ${i.nivel}`)} />
              {!!p.habilidades?.confirmados_por_mim?.length && <Item label="Adicionados por você" value={[p.habilidades.confirmados_por_mim.join(", ")]} />}
            </dl>
          </section>

          <section className="panel p-6">
            <h2 className="font-display text-2xl font-bold">Sua apresentação</h2>
            <p className="mt-1 max-w-[60ch] text-muted">Toda carta, resposta e e-mail segue este texto: mesmo jeito de falar, mesmo tamanho. A IA só adapta o miolo para cada vaga.</p>
            <textarea
              className="field mt-5 min-h-48 text-[16px]"
              value={modelo}
              onChange={(e) => setP({ ...p, apresentacao: { ...(p.apresentacao ?? {}), modelo: e.target.value } })}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <span className={`text-sm ${words > 90 ? "text-warn" : "text-faint"}`}>{words} palavras {words > 90 && "(o ideal é entre 60 e 80)"}</span>
              <button title={"Salvar apresentação\nAs próximas cartas, respostas e e-mails passam a seguir este texto. As já prontas não mudam."} className="btn-primary" onClick={() => save(p)}>
                <Save /> Salvar apresentação
              </button>
            </div>
          </section>
        </div>
        </>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value: (string | undefined)[] }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      {value.filter(Boolean).map((v, i) => (
        <dd key={i} className="font-medium">
          {v}
        </dd>
      ))}
    </div>
  );
}
