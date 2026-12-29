"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const ACCENTS = [
  { id: "purple", label: "Roxo", c: "linear-gradient(135deg,#a78bfa,#6d28d9)" },
  { id: "red", label: "Vermelho", c: "linear-gradient(135deg,#ff5a6e,#c81e4a)" },
  { id: "blue", label: "Azul", c: "linear-gradient(135deg,#5ea8ff,#1d4ed8)" },
  { id: "lime", label: "Verde-lima", c: "linear-gradient(135deg,#d4f53c,#5fa30f)" },
] as const;

type Theme = { mode: "dark" | "light"; accent: string };

export function ThemePicker() {
  const [t, setT] = useState<Theme | null>(null);
  useEffect(() => {
    const d = document.documentElement.dataset;
    setT({ mode: (d.mode as Theme["mode"]) ?? "dark", accent: d.accent ?? "purple" });
  }, []);
  function apply(next: Theme) {
    setT(next);
    document.documentElement.setAttribute("data-mode", next.mode);
    document.documentElement.setAttribute("data-accent", next.accent);
    localStorage.setItem("tenet-theme", JSON.stringify(next));
  }
  if (!t) return <div className="h-[88px]" />;

  return (
    <div className="flex flex-col items-center gap-3 md:items-stretch">
      <div className="flex flex-col gap-2 md:flex-row md:justify-between md:px-1">
        {ACCENTS.map((a) => (
          <button
            key={a.id}
            title={`Cor ${a.label.toLowerCase()}\nTroca a cor do painel e da janela da extensão.`}
            aria-label={`Tema ${a.label}`}
            aria-pressed={t.accent === a.id}
            onClick={() => apply({ ...t, accent: a.id })}
            className={`h-8 w-8 cursor-pointer rounded-full transition-transform hover:scale-110 ${t.accent === a.id ? "ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--bg)]" : ""}`}
            style={{ background: a.c }}
          />
        ))}
      </div>
      <button
        onClick={() => apply({ ...t, mode: t.mode === "dark" ? "light" : "dark" })}
        className="btn-soft btn-sm w-11 md:w-full"
        title={t.mode === "dark" ? "Modo claro\nFundo claro, melhor em lugares com muita luz." : "Modo escuro\nFundo escuro, mais confortável à noite."}
      >
        {t.mode === "dark" ? <Sun /> : <Moon />}
        <span className="hidden md:inline">{t.mode === "dark" ? "Modo claro" : "Modo escuro"}</span>
      </button>
    </div>
  );
}
