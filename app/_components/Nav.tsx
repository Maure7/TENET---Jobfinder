"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Building2, Home, Mail, Send, Settings, UserRound } from "lucide-react";
import { CatLogo } from "./CatLogo";
import { ThemePicker } from "./ThemePicker";
import { TokenMeter, type AiUsage } from "./TokenMeter";
import { usePoll } from "./hooks";

const ITEMS = [
  { href: "/", label: "Início", icon: Home, badge: "", tip: "Resumo do dia: quantas vagas estão prontas, o que o TENET buscou e o que falta conectar." },
  { href: "/fila", label: "Para enviar", icon: Send, badge: "pronta", tip: "Vagas com currículo e respostas prontos. Você abre, confere e clica em Enviar no site. O número é quantas esperam por você." },
  { href: "/vagas", label: "Vagas em curso", icon: Briefcase, badge: "", tip: "Acompanhe o que você já enviou: em análise, teste, entrevista ou encerrada. Também guarda as descartadas." },
  { href: "/emails", label: "E-mails", icon: Mail, badge: "emails", tip: "Apresentações escritas para empresas. Viram rascunho no seu Gmail e só você envia." },
  { href: "/empresas", label: "Empresas", icon: Building2, badge: "", tip: "Empresas que você segue: o TENET olha as vagas delas todo dia. A IA também sugere outras." },
  { href: "/perfil", label: "Perfil", icon: UserRound, badge: "", tip: "Seus dados, sua apresentação e os atalhos para ver suas candidaturas em cada portal." },
  { href: "/config", label: "Ajustes", icon: Settings, badge: "", tip: "Busca automática, limite de IA, Gmail e extensão do Chrome." },
];

export function Nav() {
  const path = usePathname();
  const { data } = usePoll<{ counts: Record<string, number>; readyEmails: number; running: boolean; ai?: AiUsage }>("/api/status", 4000);
  const badge = (k: string) => (k === "pronta" ? data?.counts.pronta : k === "emails" ? data?.readyEmails : undefined);

  return (
    <nav className="glass sticky top-0 z-20 flex h-dvh w-[76px] shrink-0 flex-col items-center !border-y-0 !border-l-0 px-2 py-5 md:w-[232px] md:items-stretch md:px-4">
      <Link title={data?.running ? "TENET trabalhando\nEstá buscando vagas ou escrevendo currículos agora. Clique para ver o andamento." : "TENET em espera\nNada rodando agora. A próxima busca começa sozinha. Clique para ir ao início."} href="/" className="cat-host mb-7 flex items-center gap-3 px-1 md:px-2">
        <span className="text-fg">
          <CatLogo size={48} mood={data?.running ? "run" : "float"} />
        </span>
        <span className="hidden md:block">
          <span className="font-display block text-[22px] leading-none font-bold">TENET</span>
          <span className={`mt-1.5 flex items-center gap-1.5 text-xs ${data?.running ? "text-accent" : "text-faint"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${data?.running ? "animate-pulse bg-[var(--a1)]" : "bg-[var(--faint)]"}`} />
            {data?.running ? "trabalhando" : "em espera"}
          </span>
        </span>
      </Link>

      <ul className="flex flex-col gap-1">
        {ITEMS.map((i) => {
          const active = i.href === "/" ? path === "/" : path.startsWith(i.href);
          const n = badge(i.badge);
          const Icon = i.icon;
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                title={`${i.label}\n${i.tip}`}
                className={`g2 relative flex h-11 items-center justify-center gap-3 px-3 text-[15px] transition-all [--r:13px] md:justify-start ${
                  active ? "grad font-semibold shadow-[0_8px_22px_-12px_var(--a2)]" : "text-muted hover:bg-[var(--glass-strong)] hover:text-fg md:hover:translate-x-1"
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
                <span className="hidden md:inline">{i.label}</span>
                {!!n && (
                  <span
                    className={`absolute top-0.5 right-0.5 min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-bold md:static md:ml-auto ${
                      active ? "bg-black/20" : "bg-[var(--glass-strong)] text-accent"
                    }`}
                  >
                    {n}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex flex-col gap-3">
        {data?.ai && <TokenMeter ai={data.ai} />}
        <ThemePicker />
      </div>
    </nav>
  );
}
