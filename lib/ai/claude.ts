import { spawn } from "node:child_process";
import os from "node:os";
import { getDb, nowIso } from "../db/client";
import { getSettings } from "../settings";

export type ExecResult = { code: number; stdout: string; stderr: string };
export type Exec = (args: string[], stdin: string, timeoutMs: number) => Promise<ExecResult>;

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Executa o `claude` CLI do usuário (usa a assinatura dele, sem custo extra). */
export const realExec: Exec = (args, stdin, timeoutMs) =>
  new Promise((resolve) => {
    const child = spawn(process.env.TENET_CLAUDE_BIN ?? "claude", args, {
      cwd: os.tmpdir(),
      env: { ...process.env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      stderr += "\n[timeout]";
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: String(e) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
    child.stdin.end(stdin);
  });

const MAX_CONCURRENT = 2;
// No globalThis porque o Next carrega este módulo mais de uma vez (agendador e rotas): a fila e o contador são um só.
const pool = ((globalThis as unknown as { __tenetAiPool?: { active: number; waiters: (() => void)[] } }).__tenetAiPool ??= { active: 0, waiters: [] });

export async function acquire(): Promise<void> {
  if (pool.active >= MAX_CONCURRENT) await new Promise<void>((r) => pool.waiters.push(r)); // a vaga é passada direto por release()
  else pool.active++;
}

export function release() {
  const next = pool.waiters.shift();
  if (next) next();
  else pool.active--;
}

export function aiCallsToday(): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const r = getDb().prepare("SELECT COUNT(*) n FROM ai_calls WHERE at >= ?").get(start.toISOString()) as { n: number };
  return r.n;
}

interface Usage {
  in: number;
  out: number;
  cost: number;
}

/** Tokens de uma resposta do claude -p (--output-format json). */
export function usageOf(parsed: unknown): Usage {
  const p = (parsed ?? {}) as { usage?: Record<string, number>; total_cost_usd?: number };
  const u = p.usage ?? {};
  return {
    in: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    out: u.output_tokens ?? 0,
    cost: p.total_cost_usd ?? 0,
  };
}

export function logCall(task: string, ok: boolean, ms: number, error?: string, u?: Usage, provider: "claude" | "gemini" = "claude") {
  getDb()
    .prepare("INSERT INTO ai_calls (task, ok, error, ms, at, tokens_in, tokens_out, cost_usd, provider) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(task, ok ? 1 : 0, error ?? null, ms, nowIso(), u?.in ?? null, u?.out ?? null, u?.cost ?? null, provider);
}

/** Uso de IA pelo TENET hoje: tokens separados por IA, chamadas somadas, para o contador da barra lateral. */
export function aiUsageToday() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const sum = getDb().prepare("SELECT COUNT(*) calls, COALESCE(SUM(tokens_in),0) tin, COALESCE(SUM(tokens_out),0) tout, COALESCE(SUM(cost_usd),0) cost FROM ai_calls WHERE at >= ? AND provider = ?");
  const by = (p: string) => sum.get(start.toISOString(), p) as { calls: number; tin: number; tout: number; cost: number };
  const r = by("claude");
  const g = by("gemini");
  return { gemini: { calls: g.calls, tokensIn: g.tin, tokensOut: g.tout }, calls: r.calls + g.calls, tokensIn: r.tin, tokensOut: r.tout, costUsd: r.cost, active: pool.active, limit: getSettings().dailyAiLimit };
}

export interface RunOpts {
  task: string;
  system: string;
  input: string;
  schema: object;
  model?: string;
  timeoutMs?: number;
  exec?: Exec;
}

export function buildArgs(o: Pick<RunOpts, "system" | "schema" | "model">): string[] {
  const args = [
    "-p",
    "--setting-sources", "",
    "--tools", "",
    "--strict-mcp-config",
    "--no-session-persistence",
    "--output-format", "json",
    "--system-prompt", o.system,
    "--json-schema", JSON.stringify(o.schema),
  ];
  if (o.model) args.push("--model", o.model);
  return args;
}

/** Chama o Claude e devolve a saída estruturada validada pelo schema. Uma nova tentativa em caso de falha. */
export async function runClaude<T>(o: RunOpts): Promise<AiResult<T>> {
  const limit = getSettings().dailyAiLimit;
  if (aiCallsToday() >= limit) return { ok: false, error: `Limite diário de IA atingido (${limit})` };
  const exec = o.exec ?? realExec;
  const args = buildArgs(o);
  let lastError = "";
  await acquire();
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      const r = await exec(args, o.input, o.timeoutMs ?? 240000);
      const ms = Date.now() - t0;
      let parsed: unknown;
      try {
        if (r.code !== 0 && !r.stdout.trim()) throw new Error(r.stderr.trim().slice(0, 300) || `saída ${r.code}`);
        const p = JSON.parse(r.stdout);
        parsed = p;
        if (p.is_error) throw new Error(String(p.result ?? "erro do Claude").slice(0, 300));
        const data = p.structured_output ?? JSON.parse(p.result);
        if (data == null || typeof data !== "object") throw new Error("resposta sem JSON");
        logCall(o.task, true, ms, undefined, usageOf(p));
        return { ok: true, data: data as T };
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        logCall(o.task, false, ms, lastError, parsed ? usageOf(parsed) : undefined);
        // Sem login ou limite do plano: não adianta tentar de novo.
        if (/not logged in|login|usage limit|rate limit|timeout/i.test(lastError + r.stderr)) break;
      }
    }
  } finally {
    release();
  }
  return { ok: false, error: lastError };
}
