import { describe, expect, it, vi } from "vitest";
import { aiCallsToday, aiUsageToday, buildArgs, runClaude, type Exec } from "../lib/ai/claude";
import { updateSettings } from "../lib/settings";

const ok = (data: object) => JSON.stringify({ is_error: false, result: JSON.stringify(data), structured_output: data });
const base = { task: "t", system: "s", input: "i", schema: { type: "object" } };

describe("runClaude", () => {
  it("returns structured output", async () => {
    const exec: Exec = vi.fn(async () => ({ code: 0, stdout: ok({ a: 1 }), stderr: "" }));
    const r = await runClaude<{ a: number }>({ ...base, exec });
    expect(r).toEqual({ ok: true, data: { a: 1 } });
    expect(aiCallsToday()).toBe(1);
  });

  it("retries once on invalid JSON", async () => {
    const exec = vi.fn<Exec>().mockResolvedValueOnce({ code: 0, stdout: "lixo", stderr: "" }).mockResolvedValueOnce({ code: 0, stdout: ok({ b: 2 }), stderr: "" });
    const r = await runClaude({ ...base, exec });
    expect(r.ok).toBe(true);
    expect(exec).toHaveBeenCalledTimes(2);
  });

  it("does not retry on timeout and reports the error", async () => {
    const exec = vi.fn<Exec>().mockResolvedValue({ code: 143, stdout: "", stderr: "[timeout]" });
    const r = await runClaude({ ...base, exec });
    expect(r.ok).toBe(false);
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it("respects the daily limit without calling", async () => {
    updateSettings({ dailyAiLimit: 0 });
    const exec = vi.fn<Exec>();
    const r = await runClaude({ ...base, exec });
    expect(r).toMatchObject({ ok: false });
    expect(exec).not.toHaveBeenCalled();
  });

  it("builds slim CLI args", () => {
    const a = buildArgs({ system: "x", schema: {}, model: "haiku" });
    expect(a).toContain("--strict-mcp-config");
    expect(a[a.indexOf("--tools") + 1]).toBe("");
    expect(a.slice(-2)).toEqual(["--model", "haiku"]);
  });
});

describe("token usage", () => {
  it("adds up tokens of successful and failed calls", async () => {
    const before = aiUsageToday();
    const usage = { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 100, output_tokens: 7 };
    const reply = (o: object): Exec => async () => ({ code: 0, stdout: JSON.stringify({ usage, total_cost_usd: 0.01, ...o }), stderr: "" });
    await runClaude({ ...base, exec: reply({ structured_output: { a: 1 } }) });
    await runClaude({ ...base, exec: reply({ is_error: true, result: "usage limit" }) });
    const u = aiUsageToday();
    expect(u.tokensIn - before.tokensIn).toBe(230);
    expect(u.tokensOut - before.tokensOut).toBe(14);
    expect(u.active).toBe(0);
  });
});
