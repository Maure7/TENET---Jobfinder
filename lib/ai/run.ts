import { AsyncLocalStorage } from "node:async_hooks";
import { getSettings } from "../settings";
import { aiCallsToday, runClaude, type AiResult, type RunOpts } from "./claude";
import { locksOk, runGemini } from "./gemini";

/** "score": avaliar e classificar (muitas chamadas, texto curto). "write": tudo que é escrito em nome do candidato. */
export type Tier = "score" | "write";

const forced = new AsyncLocalStorage<"gemini">();
/** Usa só o Gemini, sem reserva. Para comparar as duas IAs. */
export const onlyGemini = <T>(fn: () => Promise<T>) => forced.run("gemini", fn);

/** Porta única da IA: Gemini ou Claude conforme os Ajustes; se o Gemini falhar, o Claude assume (quando a reserva está ligada). */
export async function runAi<T>(o: Omit<RunOpts, "model"> & { tier: Tier }): Promise<AiResult<T>> {
  const { tier, ...rest } = o;
  const s = getSettings();
  const claude = () => runClaude<T>({ ...rest, model: s.models[tier] });
  if (o.exec) return claude();
  const only = forced.getStore() === "gemini";
  if (!only && (s.ai[tier] !== "gemini" || !locksOk())) return claude();
  if (aiCallsToday() >= s.dailyAiLimit) return { ok: false, error: `Limite diário de IA atingido (${s.dailyAiLimit})` };
  const r = await runGemini<T>({ ...rest, model: s.ai.models[tier] || undefined });
  if (r.ok || only || !s.ai.reserve) return r;
  return claude();
}
