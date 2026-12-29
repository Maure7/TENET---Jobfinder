import { beforeEach, describe, expect, it, vi } from "vitest";
const { claude, gemini } = vi.hoisted(() => ({ claude: vi.fn(), gemini: vi.fn() }));
vi.mock("../lib/ai/claude", async (o) => ({ ...(await o<object>()), runClaude: claude }));
vi.mock("../lib/ai/gemini", async (o) => ({ ...(await o<object>()), runGemini: gemini }));
import { onlyGemini, runAi } from "../lib/ai/run";
import { DEFAULT_SETTINGS, setState, updateSettings } from "../lib/settings";

const o = { task: "t", system: "s", input: "i", schema: {}, tier: "score" as const };
const use = (p: object) => updateSettings({ ai: { ...DEFAULT_SETTINGS.ai, ...p } });
beforeEach(() => {
  setState("geminiLocks", "2026-12-29");
  claude.mockReset().mockResolvedValue({ ok: true, data: "claude" });
  gemini.mockReset().mockResolvedValue({ ok: true, data: "gemini" });
});

describe("ordem das IAs", () => {
  it("começa só com o Claude", async () => {
    await runAi(o);
    expect(gemini).not.toHaveBeenCalled();
  });
  it("com o Gemini ativo não gasta Claude, e cada tarefa tem sua escolha", async () => {
    use({ score: "gemini" });
    expect(await runAi(o)).toMatchObject({ data: "gemini" });
    expect(claude).not.toHaveBeenCalled();
    expect(await runAi({ ...o, tier: "write" })).toMatchObject({ data: "claude" });
  });
  it("sem o teste das travas, o Gemini não é usado", async () => {
    setState("geminiLocks", null);
    use({ score: "gemini" });
    expect(await runAi(o)).toMatchObject({ data: "claude" });
    expect(gemini).not.toHaveBeenCalled();
  });
  it("Claude assume quando o Gemini falha, só se a reserva está ligada", async () => {
    gemini.mockResolvedValue({ ok: false, error: "cota" });
    use({ score: "gemini" });
    expect(await runAi(o)).toMatchObject({ data: "claude" });
    use({ score: "gemini", reserve: false });
    expect(await runAi(o)).toMatchObject({ ok: false });
  });
  it("na comparação usa só o Gemini", async () => {
    gemini.mockResolvedValue({ ok: false, error: "x" });
    expect(await onlyGemini(() => runAi(o))).toMatchObject({ ok: false });
    expect(claude).not.toHaveBeenCalled();
  });
  it("respeita o limite diário", async () => {
    use({ score: "gemini" });
    updateSettings({ dailyAiLimit: 0 });
    expect((await runAi(o)).ok).toBe(false);
    expect(gemini).not.toHaveBeenCalled();
  });
});
