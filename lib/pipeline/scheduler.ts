import type { AbroadFocus } from "../collectors/abroad";
import { getSettings, getState } from "../settings";
import { isExampleProfile } from "../profile";
import { getRunState, runCycle, type CycleReport } from "./run";

type Hook = (report: CycleReport) => Promise<void>;
const g = globalThis as unknown as { __tenetScheduler?: NodeJS.Timeout; __tenetHooks?: Hook[] };

/** Outros módulos (Gmail) registram ganchos que rodam no fim de cada ciclo. */
export function registerCycleHook(h: Hook) {
  g.__tenetHooks = [...(g.__tenetHooks ?? []), h];
}

export function triggerRun(only: { abroad?: AbroadFocus; companies?: number[] | "todas" } = {}): { started: boolean; reason?: string } {
  if (getRunState().running) return { started: false, reason: "Já está rodando" };
  if (isExampleProfile()) return { started: false, reason: "Preencha o seu perfil primeiro" };
  runCycle(only.abroad || only.companies ? only : { afterHooks: g.__tenetHooks }).catch((e) => console.error("[tenet] ciclo falhou", e));
  return { started: true };
}

export function due(): boolean {
  const s = getSettings();
  if (!s.auto) return false;
  const last = getState<string | null>("lastRunAt", null);
  if (!last) return true;
  const passed = Date.now() - new Date(last).getTime();
  return passed < 0 || passed >= s.intervalHours * 3600_000; // no futuro: o relógio estava errado naquela rodada
}

/** Roda um ciclo logo após o servidor subir (se o automático estiver ligado) e depois a cada intervalo. */
export function startScheduler() {
  if (g.__tenetScheduler) return;
  console.log("[tenet] agendador iniciado");
  // Ao ligar: só roda se já passou o intervalo desde a última rodada (reiniciar não gasta IA à toa).
  setTimeout(() => {
    if (due()) triggerRun();
  }, 15_000);
  g.__tenetScheduler = setInterval(() => {
    if (due()) triggerRun();
  }, 5 * 60_000);
}
