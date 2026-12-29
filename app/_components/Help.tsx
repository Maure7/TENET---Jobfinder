"use client";

import { Info, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface HelpContent {
  /** Uma frase: o que é esta tela. */
  what: string;
  /** Até 3 passos curtos: o que dá para fazer aqui. */
  steps: string[];
}

/** Balão de ajuda da tela. Abre sozinho na primeira visita; depois fica no botão ⓘ. */
export function Help({ id, content }: { id: string; content: HelpContent }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const key = `tenet-help-${id}`;

  useEffect(() => {
    if (!localStorage.getItem(key)) setOpen(true);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    setOpen(false);
    localStorage.setItem(key, "1");
  }

  return (
    <div ref={box} className="relative inline-flex">
      <button
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label="O que é esta tela?"
        title={"Ajuda desta página\nMostra para que ela serve e o passo a passo."}
        className={`grid h-9 w-9 cursor-pointer place-items-center rounded-full transition-colors ${open ? "grad" : "text-muted hover:bg-[var(--glass-strong)] hover:text-accent"}`}
      >
        <Info size={20} />
      </button>
      {open && (
        <div role="dialog" className="g2 glass absolute top-11 left-0 z-30 w-[340px] max-sm:fixed max-sm:inset-x-4 max-sm:top-20 max-sm:w-auto p-5 shadow-[var(--shadow)] [--r:18px]" style={{ background: "color-mix(in oklab, var(--bg) 94%, var(--a1))", backdropFilter: "blur(16px)" }}>
          <button title="Fecha a ajuda. Ela continua neste botão de informação." onClick={close} className="absolute top-3 right-3 cursor-pointer text-faint hover:text-fg" aria-label="Fechar">
            <X size={18} />
          </button>
          <p className="pr-6 text-[15px] font-semibold leading-snug">{content.what}</p>
          <ol className="mt-3 space-y-2">
            {content.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-muted">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full grad text-[11px] font-bold">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <button title="Fecha e não abre mais sozinha nesta página" onClick={close} className="btn-soft btn-sm mt-4 w-full">
            Entendi
          </button>
        </div>
      )}
    </div>
  );
}

export const HELP: Record<string, HelpContent> = {
  inicio: {
    what: "Seu resumo do dia: quantas vagas estão prontas e o que o TENET fez.",
    steps: ["Clique em Enviar em sequência.", "Em cada vaga, confira e clique em Enviar.", "Volte aqui para ver o que mudou."],
  },
  fila: {
    what: "Vagas já com currículo pronto, esperando você enviar.",
    steps: ["As vagas home office vêm primeiro. Filtre por área ou modalidade se quiser.", "Clique em Enviar em sequência: a primeira vaga abre já preenchida.", "Revise e clique em Enviar no site. A próxima abre sozinha.", "No LinkedIn você copia as respostas daqui, para proteger sua conta."],
  },
  vagas: {
    what: "Suas candidaturas em curso e a etapa de cada uma.",
    steps: ["Use as abas para ver cada etapa.", "Mude a etapa quando a empresa responder.", "Clique numa vaga para ver detalhes."],
  },
  vaga: {
    what: "Tudo sobre uma vaga: resumo, match e o currículo feito para ela.",
    steps: ["Veja no Match o que falta no currículo.", "Marque o que você sabe e gere um currículo novo.", "Clique em Abrir e preencher.", "Foi chamado para teste ou entrevista? Mude a etapa e use o Treino de entrevista."],
  },
  emails: {
    what: "E-mails para empresas, escritos com a sua apresentação.",
    steps: ["Leia e ajuste o texto se quiser.", "Clique em Criar rascunho.", "Envie pelo Gmail."],
  },
  empresas: {
    what: "Empresas que você quer acompanhar, com ou sem vaga aberta.",
    steps: ["Em Seguindo, escreva o nome da empresa e clique em Seguir empresa.", "Veja as vagas com o selo Combina com você: o currículo sai sozinho.", "Clique em Escrever e-mail para se apresentar mesmo sem vaga.", "Em Sugestões da IA, peça mais empresas por região."],
  },
  perfil: {
    what: "Seus dados. Tudo que o TENET escreve sai daqui.",
    steps: ["Ajuste sua apresentação: ela é o modelo dos textos.", "Abra os portais para ver em que etapa está cada candidatura.", "CPF, RG e endereço nunca vão para a IA."],
  },
  config: {
    what: "Ajustes da busca, da IA, do Gmail e da extensão.",
    steps: ["Ligue ou desligue a busca automática.", "Conecte o Gmail.", "Instale a extensão do Chrome."],
  },
};
