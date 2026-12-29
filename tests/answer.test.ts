import { describe, expect, it } from "vitest";
import type { Exec } from "../lib/ai/claude";
import { ownAnswers } from "../lib/db/repo";
import { answerForm, learnAnswer } from "../lib/forms/answer";
import { loadProfile } from "../lib/profile";

const WHY = { key: "w", label: "Why do you want to work here?", type: "text" };
function ai(value: string | null) {
  const inputs: { campos: { key: string }[]; respostas_dele: { resposta: string }[] }[] = [];
  const exec: Exec = async (_a, stdin) => {
    const input = JSON.parse(stdin);
    inputs.push(input);
    return { code: 0, stderr: "", stdout: JSON.stringify({ structured_output: { answers: input.campos.map((c: { key: string }) => ({ key: c.key, value })) } }) };
  };
  return { exec, inputs };
}

describe("answerForm", () => {
  it("asks the AI again for open questions, never reusing another job's text", async () => {
    const a = ai("Because I like\nthe product.");
    const r = await answerForm(null, [WHY], a.exec);
    expect(r.answers).toEqual([{ key: "w", value: "Because I like the product.", source: "ia", open: true }]);
    await answerForm(null, [WHY], a.exec);
    expect(a.inputs).toHaveLength(2);
  });

  it("reuses short factual answers and skips the cache when another version is asked", async () => {
    const a = ai("Linux");
    const f = { key: "h", label: "Sistema preferido", type: "text" };
    await answerForm(null, [f], a.exec);
    expect((await answerForm(null, [f], a.exec)).answers[0].source).toBe("cache");
    await answerForm(null, [{ ...f, avoid: "Linux" }], a.exec);
    expect(a.inputs).toHaveLength(2);
  });

  it("respects maxLength and reports AI failures", async () => {
    const r = await answerForm(null, [{ ...WHY, maxLength: 30 }], ai("First sentence is here. Second one is too long.").exec);
    expect(r.answers[0].value).toBe("First sentence is here.");
    const bad = await answerForm(null, [WHY], async () => ({ code: 1, stdout: "", stderr: "fora do ar" }));
    expect(bad.aiError).toContain("fora do ar");
    expect(bad.unanswered).toEqual([WHY.label]);
  });

  it("learns the user's own texts and shows them to the AI, but never documents or profile data", async () => {
    const mine = "I like small teams because I learn faster when I talk to everyone.";
    expect(learnAnswer(WHY, mine)).toBe(true);
    expect(learnAnswer({ key: "c", label: "CPF", type: "text" }, "000.000.000-00")).toBe(false);
    expect(learnAnswer({ key: "x", label: "Código recebido", type: "text" }, "839201")).toBe(false);
    expect(learnAnswer({ key: "t", label: "Telefone", type: "text" }, loadProfile().contato.telefone)).toBe(false);
    expect(ownAnswers().map((o) => o.resposta)).toEqual([mine]);
    const a = ai("ok");
    await answerForm(null, [WHY], a.exec);
    expect(a.inputs[0].respostas_dele[0].resposta).toBe(mine);
    const short = { key: "k", label: "Do you know anyone who works here? If so, who?", type: "text" };
    learnAnswer(short, "No.");
    await answerForm(null, [short], a.exec);
    expect(a.inputs[1].respostas_dele[0].resposta).toBe("No.");
  });

  it("smart mode sends the page and the computer, asks for review, and never accepts terms or caches", async () => {
    let input: Record<string, unknown> = {};
    const exec: Exec = async (_a, stdin) => {
      input = JSON.parse(stdin);
      return { code: 0, stderr: "", stdout: JSON.stringify({ structured_output: { answers: [{ key: "os", value: "Linux", falta: null }, { key: "net", value: null, falta: "Informe a velocidade da sua internet." }] } }) };
    };
    const fields = [
      { key: "os", label: "Main machine", type: "text", context: "What do you run at home?" },
      { key: "net", label: "Download rate", type: "text" },
      { key: "t", label: "I agree to the terms", type: "checkbox" },
    ];
    const r = await answerForm(null, fields, exec, { page: "Remote role" });
    expect(r.answers).toEqual([{ key: "os", value: "Linux", source: "ia", open: true }]);
    expect(Object.keys(r.notes).sort()).toEqual(["net", "t"]);
    expect(input).toMatchObject({ pagina: "Remote role", campos: [{ key: "os", context: "What do you run at home?" }, { key: "net" }] });
    expect((input as { fatos: { computador: { memoria: string } } }).fatos.computador.memoria).toContain("GB");
    expect((await answerForm(null, [fields[0]], ai("BSD").exec)).answers[0].source).toBe("ia");
  });
});
