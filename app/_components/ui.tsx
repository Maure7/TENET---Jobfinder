"use client";

import { STATUS_LABEL } from "./api";
import { JumpyCat } from "./CatLogo";
import { Help, HELP } from "./Help";

const mix = (v: string, p: number) => `color-mix(in oklab, var(${v}) ${p}%, transparent)`;
const TONE: Record<string, { c: string; bg?: number }> = {
  pronta: { c: "--a-text", bg: 12 },
  aberta: { c: "--a-text" },
  aplicada: { c: "--ok", bg: 10 },
  em_analise: { c: "--ok" },
  teste: { c: "--warn", bg: 10 },
  entrevista: { c: "--warn", bg: 16 },
  oferta: { c: "--ok", bg: 20 },
  erro_ia: { c: "--bad" },
};

export function StatusBadge({ status }: { status: string }) {
  const t = TONE[status];
  return (
    <span className="chip" style={t ? { color: `var(${t.c})`, borderColor: mix(t.c, 40), background: t.bg ? mix(t.c, t.bg) : undefined } : undefined}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

/** Nota da IA num anel: o gradiente do tema preenche proporcionalmente. */
export function ScoreRing({ value, size = 48 }: { value: number | null; size?: number }) {
  const v = value ?? 0;
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const id = `sr-${size}`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={value == null ? "Sem nota\nA IA ainda não avaliou esta vaga." : `Nota ${v} de 100\nO quanto a vaga combina com o seu perfil, segundo a IA. Compara nível, requisitos e idioma.`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--a1)" />
            <stop offset="1" stopColor="var(--a2)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth={4} />
        {value != null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} />}
      </svg>
      <span className="font-display absolute inset-0 grid place-items-center font-bold tabular-nums" style={{ fontSize: size * 0.32 }}>
        {value ?? "–"}
      </span>
    </div>
  );
}

export function PageHeader({ title, subtitle, help, children }: { title: string; subtitle?: string; help?: keyof typeof HELP; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[34px] leading-[1.05] font-bold md:text-[40px]">{title}</h1>
          {help && <Help id={help} content={HELP[help]} />}
        </div>
        {subtitle && <p className="mt-2 max-w-[62ch] text-[15px] text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="panel flex flex-col items-center px-6 pt-10 pb-12 text-center">
      <div className="mb-3 text-accent">
        <JumpyCat size={96} />
      </div>
      <p className="font-display text-xl font-semibold">{title}</p>
      {children && <p className="mt-2 max-w-[48ch] text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Toggle({ on, onChange, label, tip }: { on: boolean; onChange: (v: boolean) => void; label: string; tip?: string }) {
  return (
    <button title={`${on ? "Ligado" : "Desligado"}\n${tip ?? `Clique para ${on ? "desligar" : "ligar"}: ${label}.`}`} role="switch" aria-checked={on} onClick={() => onChange(!on)} className="group flex cursor-pointer items-center gap-3 text-[15px]">
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "grad" : "bg-[var(--glass-strong)] ring-1 ring-[var(--line-strong)]"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
      <span className={on ? "text-fg" : "text-muted group-hover:text-fg"}>{label}</span>
    </button>
  );
}

/** Abas para filtros. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number; tip?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="g2 glass inline-flex flex-wrap gap-1 p-1 [--r:16px]">
      {options.map((o) => (
        <button title={o.tip ? `${o.label}\n${o.tip}` : `Mostra só: ${o.label}`}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`g2 flex h-9 cursor-pointer items-center gap-2 px-3.5 text-sm font-medium transition-all [--r:12px] ${
            value === o.value ? "grad shadow-[0_6px_18px_-10px_var(--a2)]" : "text-muted hover:-translate-y-px hover:bg-[var(--glass-strong)] hover:text-fg"
          }`}
        >
          {o.label}
          {o.count != null && <span className={`text-xs tabular-nums ${value === o.value ? "opacity-75" : "text-faint"}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "ok" | "bad"; children: React.ReactNode }) {
  const v = tone === "ok" ? "--ok" : tone === "bad" ? "--bad" : "--a1";
  return (
    <div className="g2 mb-5 border px-4 py-3 text-[15px] [--r:14px]" style={{ borderColor: mix(v, 40), background: mix(v, 10) }}>
      {children}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Enquanto a página busca os dados. */
export function CatLoading({ text = "Farejando os dados…" }: { text?: string }) {
  return (
    <div className="flex flex-col items-center py-24 text-muted" role="status">
      <span className="text-accent">
        <JumpyCat size={88} mood="run" />
      </span>
      <p className="mt-3">{text}</p>
    </div>
  );
}
