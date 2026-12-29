"use client";

import { useRef } from "react";
import { CAT_BODY, CAT_SHADOW, CAT_TRANSFORM, CAT_VIEWBOX } from "./catPath";

export type CatMood = "still" | "float" | "run";

/**
 * Gatinho espantado do TENET. Cor = currentColor.
 * mood: float flutua devagar, run corre (TENET trabalhando). O susto (.cat-startle) vem do hover em qualquer pai com .cat-host.
 */
export function CatLogo({ size = 40, mood = "still", className = "" }: { size?: number; mood?: CatMood; className?: string }) {
  return (
    <svg viewBox={CAT_VIEWBOX} width={size} height={size} fill="currentColor" className={`cat cat-${mood} ${className}`} aria-hidden>
      <g className="cat-jump">
        <g className="cat-body">
          <g transform={CAT_TRANSFORM}>
            <path fillRule="evenodd" d={CAT_BODY} />
          </g>
        </g>
      </g>
      <g transform={CAT_TRANSFORM}>
        <path className="cat-shadow" d={CAT_SHADOW} opacity={0.9} />
      </g>
    </svg>
  );
}

/** Gato que se assusta também ao clicar. Só enfeite: não entra na navegação por teclado. */
export function JumpyCat({ size, mood = "float", onPoke }: { size: number; mood?: CatMood; onPoke?: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  function poke() {
    const el = box.current;
    if (!el) return;
    el.classList.remove("cat-poked");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("cat-poked");
    onPoke?.();
  }
  return (
    <span ref={box} onClick={poke} className="cat-host inline-block cursor-pointer select-none">
      <CatLogo size={size} mood={mood} />
    </span>
  );
}
