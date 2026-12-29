"use client";

import { Sparkles } from "lucide-react";

export interface AiUsage {
  calls: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  active: number;
  limit: number;
  gemini?: { calls: number; tokensIn: number; tokensOut: number };
}

const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

/** Tokens gastos pelo TENET hoje, por IA, atualizado a cada poucos segundos. */
export function TokenMeter({ ai }: { ai: AiUsage }) {
  const total = ai.tokensIn + ai.tokensOut;
  const pct = Math.min(100, (ai.calls / Math.max(1, ai.limit)) * 100);
  const g = ai.gemini?.calls ? ai.gemini : null;
  const tip = `Uso de IA hoje\nSó o que o TENET gastou no Claude: ${ai.tokensIn.toLocaleString("pt-BR")} tokens lidos (com cache), ${ai.tokensOut.toLocaleString("pt-BR")} escritos, ${ai.calls} de ${ai.limit} chamadas${ai.costUsd ? `, equivalente a US$ ${ai.costUsd.toFixed(2)} na API` : ""}${g ? `. Gemini hoje: ${(g.tokensIn + g.tokensOut).toLocaleString("pt-BR")} tokens em ${g.calls} chamadas` : ""}`;
  return (
    <div title={tip} tabIndex={0} className="g2 panel flex flex-col items-center gap-1.5 px-2 py-2.5 [--r:13px] md:items-stretch md:px-3">
      <div className="flex items-center gap-2 text-xs text-muted">
        <Sparkles size={15} className={ai.active ? "animate-pulse text-accent" : ""} />
        <span className="hidden md:inline">{ai.active ? "IA escrevendo…" : g ? "Claude hoje" : "Tokens hoje"}</span>
      </div>
      <div className="font-display text-sm font-bold md:text-lg">{fmt(total)}</div>
      <div className="hidden justify-between text-[11px] text-faint md:flex">
        <span>{fmt(ai.tokensIn)} lidos</span>
        <span>{fmt(ai.tokensOut)} escritos</span>
      </div>
      {g && (
        <div className="hidden justify-between text-xs text-muted md:flex">
          <span>Gemini hoje</span>
          <span className="font-semibold text-fg">{fmt(g.tokensIn + g.tokensOut)}</span>
        </div>
      )}
      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--glass-strong)]">
        <div className="grad h-full rounded-full transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
