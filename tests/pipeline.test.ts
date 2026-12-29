import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/resume/pdf", () => ({
  renderPdf: vi.fn(async (_html: string, out: string) => out),
  photoDataUrl: () => undefined,
  closeBrowser: async () => {},
}));

import { runCycle } from "../lib/pipeline/run";
import { listJobs } from "../lib/db/repo";
import type { Exec } from "../lib/ai/claude";

const resumeDoc = {
  headline: "Suporte de TI",
  summary: "Resumo.",
  skills: [{ group: "Suporte", items: ["Chamados"] }],
  experiences: [{ id: "exp1", title: "Auxiliar de TI", bullets: ["Atendi usuários."] }],
  projects: [],
  coverLetter: "Olá",
};

/** IA falsa: responde conforme a tarefa (identificada pelo system prompt). */
const fakeExec: Exec = async (args, stdin) => {
  const system = args[args.indexOf("--system-prompt") + 1];
  let data: unknown;
  if (system.includes("avalia vagas")) {
    const { vagas } = JSON.parse(stdin);
    data = { results: vagas.map((v: { id: number; titulo: string }) => ({ id: v.id, score: v.titulo.includes("Help") ? 85 : 20, area: "TI", resumeBase: "TI", reason: "ok" })) };
  } else data = resumeDoc;
  return { code: 0, stdout: JSON.stringify({ is_error: false, structured_output: data }), stderr: "" };
};

describe("runCycle", () => {
  it("collects, filters, scores and prepares", async () => {
    const collect = async () => [
      {
        source: "gupy",
        jobs: [
          { source: "gupy", url: "https://a", title: "Help Desk N1", company: "A", city: "Campinas", workplace: "onsite" as const },
          { source: "gupy", url: "https://b", title: "Suporte Técnico", company: "B", city: "Americana", workplace: "onsite" as const },
          { source: "gupy", url: "https://c", title: "Gerente de TI", company: "C", city: "Americana", workplace: "onsite" as const },
        ],
      },
      { source: "remotive", jobs: [], error: "caiu" },
    ];
    const r = await runCycle({ exec: fakeExec, collect });
    expect(r.passedFilter).toBe(2);
    expect(r.scored).toBe(2);
    expect(r.prepared).toBe(1);
    expect(r.errors).toContain("remotive: caiu");
    const byTitle = Object.fromEntries(listJobs().map((j) => [j.title, j.status]));
    expect(byTitle).toEqual({ "Help Desk N1": "pronta", "Suporte Técnico": "descartada_nota", "Gerente de TI": "descartada_filtro" });
    const ready = listJobs({ status: "pronta" })[0];
    expect(JSON.parse(ready.salaryAsk!)).toMatchObject({ amount: 2000, currency: "BRL" });
  });

  it("prepara a vaga home office antes da presencial de nota maior", async () => {
    const { upsertJob, setStatus, updateJob } = await import("../lib/db/repo");
    const { updateSettings } = await import("../lib/settings");
    updateSettings({ maxPreparePerCycle: 1 });
    const add = (title: string, locationClass: string, score: number) => {
      const { id } = upsertJob({ source: "gupy", url: `https://${title}`, title, company: title, workplace: locationClass === "remoto_br" ? "remote" : "onsite" });
      updateJob(id, { locationClass, score });
      setStatus(id, "preparar");
    };
    add("Help Desk remoto", "remoto_br", 70);
    add("Help Desk presencial", "regiao", 95);
    await runCycle({ exec: fakeExec, skipCollect: true });
    expect(Object.fromEntries(listJobs().map((j) => [j.title, j.status]))).toEqual({ "Help Desk remoto": "pronta", "Help Desk presencial": "preparar" });
  });

  it("marks job as erro_ia when preparation fails and keeps going", async () => {
    const failing: Exec = async (args, stdin) => {
      const system = args[args.indexOf("--system-prompt") + 1];
      if (system.includes("avalia vagas")) return fakeExec(args, stdin, 1);
      return { code: 1, stdout: "", stderr: "boom" };
    };
    const collect = async () => [{ source: "gupy", jobs: [{ source: "gupy", url: "https://a", title: "Help Desk", company: "A", city: "Americana", workplace: "onsite" as const }] }];
    const r = await runCycle({ exec: failing, collect });
    expect(r.prepared).toBe(0);
    expect(listJobs()[0].status).toBe("erro_ia");
  });

  it("busca no exterior só mexe nas vagas dela e não adia a busca automática", async () => {
    const { upsertJob, setStatus } = await import("../lib/db/repo");
    const { getState } = await import("../lib/settings");
    const old = upsertJob({ source: "gupy", url: "https://old", title: "Help Desk local", company: "L", city: "Americana", workplace: "onsite" });
    setStatus(old.id, "avaliar");
    const before = getState("lastRunAt", null);
    let only: string[] | undefined;
    const collect = async (_e: Record<string, boolean>, o?: string[]) => {
      only = o;
      const base = { source: "himalayas", workplace: "remote" as const, country: "LATAM" };
      return [{ source: "himalayas", jobs: [
        { ...base, url: "https://1", title: "Help Desk Associate", company: "A" },
        { ...base, url: "https://2", title: "Junior Developer", company: "B" },
      ] }];
    };
    const r = await runCycle({ exec: fakeExec, collect, abroad: "suporte" });
    expect(only).toContain("jobicy");
    expect(only).not.toContain("gupy");
    expect(r).toMatchObject({ abroad: "suporte", scored: 1, prepared: 1, waiting: 0 });
    expect(Object.fromEntries(listJobs().map((j) => [j.title, j.status]))).toEqual({ "Help Desk local": "avaliar", "Help Desk Associate": "pronta" });
    expect(getState("lastRunAt", null)).toBe(before);
  });
});
