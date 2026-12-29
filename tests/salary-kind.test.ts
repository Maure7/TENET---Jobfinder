import { describe, expect, it } from "vitest";
import { linkedinQueries } from "../lib/collectors/linkedin";
import type { NewJob } from "../lib/db/repo";
import { loadProfile, saveProfile } from "../lib/profile";
import { dailyHours, jobKind } from "../lib/rules/kind";
import { classifyLocation } from "../lib/rules/locations";
import { prefilter } from "../lib/rules/prefilter";
import { announcedBrl, salaryAsk } from "../lib/rules/salary";

const job = (p: Partial<NewJob>): NewJob => ({ source: "gupy", url: "https://x", title: "", workplace: "remote", ...p });
const ask = (p: Partial<NewJob>, area: "TI" | "Escritorio" = "TI") => salaryAsk(job(p), area).amount;

describe("tipo da vaga", () => {
  it("reconhece aprendiz e estágio pelo cargo ou pelo contrato", () => {
    expect(jobKind({ title: "Jovem Aprendiz (Suporte)" })).toBe("aprendiz");
    expect(jobKind({ title: "Estagiário em Backend", contract: "Meio período" })).toBe("estagio");
    expect(jobKind({ title: "Auxiliar de TI", contract: "Estágio" })).toBe("estagio");
    expect(jobKind({ title: "Software Engineering Intern" })).toBe("estagio");
    expect(jobKind({ title: "Internal Support Analyst", contract: "Full Time" })).toBe("emprego");
    expect(jobKind({ title: "Assistente de TI", contract: "CLT" })).toBe("emprego");
  });

  it("lê a jornada do anúncio", () => {
    expect(dailyHours("Jornada de 6h/dia, segunda a sexta")).toBe(6);
    expect(dailyHours("Carga horária: 20 horas semanais")).toBe(4);
    expect(dailyHours("Atendimento 24 horas")).toBeNull();
  });
});

describe("pretensão pelo tipo da vaga", () => {
  it("aprendiz pede menos que estágio, que pede menos que emprego", () => {
    expect(ask({ title: "Jovem Aprendiz" }, "Escritorio")).toBe(800);
    expect(ask({ title: "Jovem Aprendiz", description: "6 horas por dia" }, "Escritorio")).toBe(1200);
    expect(ask({ title: "Estágio em TI" })).toBe(1200);
    expect(ask({ title: "Estágio em TI", description: "4h por dia" })).toBe(800);
    expect(ask({ title: "Estágio administrativo" }, "Escritorio")).toBe(1000);
    expect(ask({ title: "Assistente de TI" })).toBe(2000);
    expect(ask({ source: "remotive", title: "IT Support Intern", country: "Worldwide" })).toBe(800);
  });

  it("usa o valor que a própria vaga anuncia, sem confundir com benefício", () => {
    expect(ask({ title: "Estágio em TI", description: "Bolsa auxílio: R$ 1.450,00 + VT" })).toBe(1450);
    expect(ask({ title: "Assistente de TI", salaryText: "R$ 2.600,00" })).toBe(2600);
    expect(announcedBrl({ description: "Vale alimentação de R$ 900. Bolsa de estudos de até R$ 1.000" })).toBeNull();
    expect(announcedBrl({ description: "Salário a combinar.\nVale R$ 800" })).toBeNull();
  });

  it("descarta estágio presencial que obrigaria a mudar de cidade", () => {
    const far = { title: "Estágio em TI", city: "Recife", state: "PE", workplace: "onsite" as const };
    expect(prefilter(job(far)).ok).toBe(false);
    expect(prefilter(job({ ...far, workplace: "remote" })).ok).toBe(true);
  });
});

describe("lugares do perfil", () => {
  it("aceita cidade e país vizinho quando o perfil pede", () => {
    const p = loadProfile();
    p.busca = { ...p.busca, casa: { nome: "Fronteira", cidades: ["Limeira", "Colonia|Uruguai"] }, paises_presencial: ["Uruguai"] };
    saveProfile(p);
    const colonia = job({ title: "Soporte", city: "Colonia", country: "Uruguay", workplace: "onsite" });
    expect(classifyLocation(colonia)).toBe("casa");
    expect(classifyLocation({ ...colonia, city: "Montevideo" })).toBe("pais_vizinho");
    expect(salaryAsk(colonia, "TI")).toMatchObject({ amount: null, currency: "UYU" });
  });

  it("não confunde estado americano com brasileiro", () => {
    expect(classifyLocation(job({ source: "linkedin", city: "Boston", state: "MA", country: "United States", workplace: "onsite" }))).toBe("exterior_presencial");
  });
});

describe("home office primeiro", () => {
  it("LinkedIn procura remoto antes e com mais termos", () => {
    const first = linkedinQueries(["Campinas"], true);
    expect(first.map((q) => q.workplace)).toEqual(["remote", "hybrid", "onsite"]);
    expect(first[0].terms.length).toBeGreaterThan(first[1].terms.length);
    expect(linkedinQueries(["Campinas"], false).map((q) => q.workplace)).toEqual(["hybrid", "onsite", "remote"]);
  });
});
