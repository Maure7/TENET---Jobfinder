"use client";

import { useEffect, useRef, useState } from "react";
import { CatLogo } from "./CatLogo";

interface Tip {
  head: string;
  text: string;
  x: number;
  y: number;
  side: "top" | "bottom" | "right";
}

/**
 * Tooltip único para o app todo: qualquer elemento com `title` mostra este balão no lugar do lento do navegador.
 * "Título\nexplicação" vira duas partes: o que é e o que acontece ao clicar. Fica fora dos cards, então nunca é cortado.
 */
export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const SEL = "[title]:not(iframe), [data-tip], button, a, select";
    function show(el: HTMLElement) {
      const text = el.dataset.tip;
      if (!text) return;
      const r = el.getBoundingClientRect();
      const cut = text.indexOf("\n");
      const parts = { head: cut > 0 ? text.slice(0, cut) : "", text: text.slice(cut + 1) };
      // No menu o balão sai para o lado, para não cobrir os outros itens.
      if (el.closest("nav") && r.right + 310 < window.innerWidth) return setTip({ ...parts, x: r.right + 12, y: r.top + r.height / 2, side: "right" });
      const below = r.top < 130;
      setTip({ ...parts, x: Math.min(Math.max(r.left + r.width / 2, 160), window.innerWidth - 160), y: below ? r.bottom + 9 : r.top - 9, side: below ? "bottom" : "top" });
    }
    function over(e: Event) {
      const el = (e.target as HTMLElement)?.closest?.(SEL) as HTMLElement | null;
      if (!el || el === current.current) return;
      // Troca o title nativo por data-tip (evita dois balões).
      if (el.title) {
        el.dataset.tip = el.title;
        el.removeAttribute("title");
        if (!el.getAttribute("aria-label") && !el.textContent?.trim()) el.setAttribute("aria-label", el.dataset.tip.split("\n")[0]);
      }
      current.current = el;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => show(el), e.type === "focusin" ? 0 : 350);
    }
    function out(e: Event) {
      const el = (e.target as HTMLElement)?.closest?.(SEL);
      const to = (e as MouseEvent).relatedTarget as Node | null;
      if (el && to && el.contains(to)) return;
      current.current = null;
      if (timer.current) clearTimeout(timer.current);
      setTip(null);
    }
    const hide = () => {
      current.current = null;
      setTip(null);
    };
    document.addEventListener("mouseover", over);
    document.addEventListener("mouseout", out);
    document.addEventListener("focusin", over);
    document.addEventListener("focusout", out);
    document.addEventListener("mousedown", hide);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("mouseover", over);
      document.removeEventListener("mouseout", out);
      document.removeEventListener("focusin", over);
      document.removeEventListener("focusout", out);
      document.removeEventListener("mousedown", hide);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!tip) return null;
  return (
    <div
      role="tooltip"
      className="g2 rise [animation-duration:140ms] pointer-events-none fixed z-[100] w-max max-w-[300px] border border-line-strong px-3.5 py-2.5 text-[13.5px] leading-snug whitespace-pre-line [--r:13px]"
      style={{
        left: tip.x,
        top: tip.y,
        translate: { top: "-50% -100%", bottom: "-50% 0", right: "0 -50%" }[tip.side],
        background: "var(--bg-2)",
        color: "var(--fg)",
        boxShadow: "var(--shadow)",
      }}
    >
      {tip.head && (
        <strong className="mb-1 flex items-center gap-1.5 text-[14px] font-bold">
          <span className="text-accent"><CatLogo size={20} /></span>
          {tip.head}
        </strong>
      )}
      <span className={tip.head ? "text-muted" : ""}>{tip.text}</span>
    </div>
  );
}
