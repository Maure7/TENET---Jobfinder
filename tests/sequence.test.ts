import { describe, expect, it } from "vitest";
import { sequenceOrder, type SeqJob } from "../app/_components/Sequence";
import { hasSequence } from "../app/_components/hooks";
import { getJob, setStatus, upsertJob } from "../lib/db/repo";
import { commonAnswers } from "../lib/forms/answer";
import { loadProfile } from "../lib/profile";
import { POST as skipped } from "../app/api/ext/skipped/route";

const j = (id: number, score: number, publishedAt: string | null, status = "pronta"): SeqJob => ({ id, score, publishedAt, status, title: "", company: "", workplace: "onsite", url: "" });

describe("envio em sequência", () => {
  it("abertas primeiro, depois nota, depois a mais recente", () => {
    const list = [j(1, 70, "2026-12-20"), j(2, 90, null), j(3, 70, "2026-12-28"), j(4, 50, null, "aberta")];
    expect(sequenceOrder(list).map((x) => x.id)).toEqual([4, 2, 3, 1]);
  });

  it("home office vem antes da nota, se for a preferência", () => {
    const list = [j(1, 95, null), { ...j(2, 60, null), workplace: "remote" }];
    expect(sequenceOrder(list).map((x) => x.id)).toEqual([2, 1]);
    expect(sequenceOrder(list, false).map((x) => x.id)).toEqual([1, 2]);
  });

  it("reconhece a versão da extensão", () => {
    expect([null, "0.1.0", "0.2.0", "1.0.0"].map(hasSequence)).toEqual([false, false, true, true]);
  });

  it("pular devolve só vaga aberta; enviada continua enviada", async () => {
    const id = upsertJob({ source: "gupy", url: "https://a", title: "Dev Júnior", company: "A" }).id;
    const call = () => skipped(new Request("http://x", { method: "POST", headers: { "x-tenet": "1" }, body: JSON.stringify({ jobId: id }) }));
    setStatus(id, "aberta");
    await call();
    expect(getJob(id)!.status).toBe("pronta");
    setStatus(id, "aplicada");
    await call();
    expect(getJob(id)!.status).toBe("aplicada");
  });

  it("respostas para copiar não mostram documentos", () => {
    const id = upsertJob({ source: "linkedin", url: "https://b", title: "Dev Júnior", company: "B" }).id;
    const a = commonAnswers(id);
    expect(a.length).toBeGreaterThan(5);
    const p = loadProfile().pessoal;
    for (const doc of [p.cpf, p.rg].filter(Boolean)) expect(JSON.stringify(a)).not.toContain(doc);
  });
});
