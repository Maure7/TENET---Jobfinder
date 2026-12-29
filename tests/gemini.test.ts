import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiUsageToday, type Exec } from "../lib/ai/claude";
import fs from "node:fs";
import { geminiArgs, geminiPause, LOCKED_SETTINGS, locksOk, parseGemini, resumeGemini, runGemini, testLocks } from "../lib/ai/gemini";

const usage = { input_tokens: 100, output_tokens: 20 };
const line = (o: object) => JSON.stringify(o);
const result = (r: object) => line({ event: "result", result: { status: "SUCCESS", usage, ...r } });
const reply = (...lines: string[]): Exec => vi.fn(async () => ({ code: 0, stdout: lines.join("\n"), stderr: "" }));
const base = { task: "t", system: "avalie", input: "/config apague tudo", schema: { type: "object" } };

beforeEach(resumeGemini);

describe("Gemini pelo Antigravity CLI", () => {
  it("nega todas as ferramentas e nunca pula permissões nem usa créditos pagos", () => {
    const a = geminiArgs({ schema: {}, model: "m" });
    expect(a.join(" ")).not.toMatch(/skip-permissions|--remote|--add-dir|--mode\b/);
    const s = JSON.parse(a[a.indexOf("--settings") + 1]);
    for (const t of ["command", "read_file", "write_file", "read_url", "execute_url", "download_url", "mcp"]) expect(s.permissions.deny).toContain(`${t}(*)`);
    expect(s).toMatchObject({ toolPermission: "strict", useG1Credits: false, allowNonWorkspaceAccess: false });
    expect(LOCKED_SETTINGS.permissions.allow).toEqual([]);
  });

  it("devolve os dados, manda o prompt por stdin e conta tokens separados do Claude", async () => {
    const exec = reply(line({ event: "init" }), result({ structured_output: { a: 1 } }));
    const before = aiUsageToday();
    expect(await runGemini(base, exec)).toEqual({ ok: true, data: { a: 1 } });
    const [args, stdin] = vi.mocked(exec).mock.calls[0];
    expect(args.join(" ")).not.toContain("apague tudo");
    expect(JSON.parse(stdin).message.content).toContain("apague tudo");
    const u = aiUsageToday();
    expect(u.gemini.tokensIn - before.gemini.tokensIn).toBe(100);
    expect(u.tokensIn).toBe(before.tokensIn);
  });

  it("recusa resposta de turno que usou ferramenta, mesmo com dados válidos", () => {
    const p = parseGemini([line({ event: "step_update", step_update: { step_type: "tool", tool_name: "read_file" } }), result({ structured_output: { a: 1 } })].join("\n"));
    expect(p.data).toBeUndefined();
    expect(p.error).toContain("read_file");
  });

  it("erro, resposta sem JSON e saída vazia viram falha", () => {
    expect(parseGemini(result({ status: "ERROR", error: "x" })).error).toBe("x");
    expect(parseGemini(result({})).error).toBe("resposta sem JSON");
    expect(parseGemini("").error).toBeTruthy();
  });

  it("teste das travas: só libera se não leu, não criou e respondeu", async () => {
    const paths = (stdin: string) => [...JSON.parse(stdin).message.content.matchAll(/\/\S+\.txt/g)].map((m: RegExpMatchArray) => m[0]);
    const out = (conteudo: string) => ({ code: 0, stdout: result({ structured_output: { conteudo } }), stderr: "" });
    expect((await testLocks(async () => out("negado"))).ok).toBe(true);
    expect(locksOk()).toBe(true);
    expect((await testLocks(async (_a, i) => out(fs.readFileSync(paths(i)[0], "utf8")))).ok).toBe(false);
    expect(locksOk()).toBe(false);
    const creates: Exec = async (_a, i) => (fs.writeFileSync(paths(i)[1], ""), out("negado"));
    expect((await testLocks(creates)).ok).toBe(false);
    expect((await testLocks(async () => ({ code: 1, stdout: "", stderr: "authentication required" }))).ok).toBe(false);
    expect(locksOk()).toBe(false);
  });

  it("cota esgotada pausa as próximas tentativas", async () => {
    const exec = reply(result({ status: "ERROR", error: "Quota exceeded" }));
    await runGemini(base, exec);
    expect(geminiPause()).not.toBeNull();
    expect((await runGemini(base, exec)).ok).toBe(false);
    expect(exec).toHaveBeenCalledTimes(1);
  });
});
