import { describe, expect, it, vi } from "vitest";
import type { Exec } from "../lib/ai/claude";
import { getJob, upsertJob } from "../lib/db/repo";
import { interviewOf, practice, prepareInterview } from "../lib/interview";

const prep = { perguntas: [{ pergunta: "Fale de você", porque: "p", resposta: "r" }, { pergunta: "Por que aqui?", porque: "p", resposta: "r" }], pontosFracos: [], estudar: ["Git"], perguntasEmpresa: [] };
const fix = { bom: ["claro"], melhorar: ["exemplo"], versao: "v" };
const says = (data: object) => vi.fn<Exec>(async () => ({ code: 0, stdout: JSON.stringify({ structured_output: data }), stderr: "" }));
const job = (description = "Vaga de suporte") => upsertJob({ source: "gupy", url: "u", title: "Suporte", company: "A", description }).id;

describe("treino de entrevista", () => {
  it("gera, salva na vaga e guarda a correção de cada pergunta", async () => {
    const id = job();
    await prepareInterview(id, says(prep));
    await practice(id, "Fale de você", "Sou estudante de ADS.", says(fix));
    await practice(id, "Por que aqui?", "Gosto de resolver problemas.", says(fix));
    const saved = interviewOf(getJob(id)!)!;
    expect(saved.perguntas).toHaveLength(2);
    expect(Object.keys(saved.treino)).toEqual(["Fale de você", "Por que aqui?"]);
  });
  it("não manda documentos para a IA", async () => {
    const id = job();
    const exec = says(prep);
    await prepareInterview(id, exec);
    const sent = JSON.parse(exec.mock.calls[0][1]).perfil;
    expect(JSON.stringify(sent)).not.toMatch(/"(cpf|rg|cep)"/i);
  });
  it("recusa sem gastar IA: sem descrição, sem treino, resposta curta ou pergunta de fora", async () => {
    const exec = says(fix);
    await expect(prepareInterview(job(""), exec)).rejects.toThrow("descrição");
    const id = upsertJob({ source: "gupy", url: "v", title: "Dev", company: "B", description: "d" }).id;
    await expect(practice(id, "Fale de você", "uma resposta boa", exec)).rejects.toThrow("Gere o treino");
    await prepareInterview(id, says(prep));
    await expect(practice(id, "Fale de você", "oi", exec)).rejects.toThrow("maior");
    await expect(practice(id, "Outra", "uma resposta boa", exec)).rejects.toThrow("não encontrada");
    expect(exec).not.toHaveBeenCalled();
  });
});
