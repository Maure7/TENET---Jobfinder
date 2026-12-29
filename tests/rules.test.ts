import { describe, expect, it } from "vitest";
import { prefilter, titleArea } from "../lib/rules/prefilter";
import { parseSalary, salaryAsk } from "../lib/rules/salary";
import { classifyLocation, remoteAllowsBrazil } from "../lib/rules/locations";
import { pickLanguage } from "../lib/rules/language";
import type { NewJob } from "../lib/db/repo";

const job = (p: Partial<NewJob>): NewJob => ({ source: "gupy", url: "https://x", title: "", ...p });

describe("prefilter", () => {
  it("descarta anúncio antigo (provavelmente encerrado)", () => {
    const old = new Date(Date.now() - 200 * 86_400_000).toISOString();
    const r = prefilter(job({ title: "Desenvolvedor Júnior", city: "Campinas", state: "São Paulo", workplace: "onsite", publishedAt: old }));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/antigo/);
  });

  it("accepts junior support in Americana as TI", () => {
    const r = prefilter(job({ title: "Analista de Suporte Jr", city: "Americana", state: "São Paulo", workplace: "onsite" }));
    expect(r).toMatchObject({ ok: true, area: "TI", locationClass: "regiao" });
  });
  it("accepts office assistant at home", () => {
    const r = prefilter(job({ title: "Auxiliar Administrativo", city: "Limeira", workplace: "onsite" }));
    expect(r).toMatchObject({ ok: true, area: "Escritorio", locationClass: "casa" });
  });
  it("rejects senior roles", () => {
    expect(prefilter(job({ title: "Desenvolvedor Sênior React", workplace: "remote" })).ok).toBe(false);
    expect(prefilter(job({ title: "Sr. Software Engineer", workplace: "remote" })).ok).toBe(false);
  });
  it("rejects relocation jobs that pay under 4k", () => {
    const r = prefilter(job({ title: "Técnico de Suporte", city: "Ribeirão Preto", state: "São Paulo", workplace: "onsite", salaryText: "R$ 2.500,00" }));
    expect(r.ok).toBe(false);
  });
  it("keeps relocation jobs without salary and asks 4000", () => {
    const j = job({ title: "Técnico de Suporte", city: "Ribeirão Preto", state: "São Paulo", workplace: "onsite" });
    expect(prefilter(j).ok).toBe(true);
    expect(salaryAsk(j, "TI")).toMatchObject({ amount: 4000, currency: "BRL" });
  });
  it("rejects US-only remote and accepts worldwide", () => {
    expect(prefilter(job({ source: "remotive", title: "Junior Developer", workplace: "remote", country: "USA Only" })).ok).toBe(false);
    expect(prefilter(job({ source: "remotive", title: "Junior Developer", workplace: "remote", country: "Worldwide" })).ok).toBe(true);
  });
  it("rejects 5+ years requirement", () => {
    expect(prefilter(job({ title: "Developer", workplace: "remote", description: "We need 5+ years of experience" })).ok).toBe(false);
  });
  it("handles empty location without crashing", () => {
    const r = prefilter(job({ title: "Help Desk N1" }));
    expect(r).toMatchObject({ ok: true, locationClass: "remoto_br" });
  });
  it("rejects unrelated jobs", () => {
    expect(prefilter(job({ title: "Eletricista de Manutenção" })).ok).toBe(false);
  });
});

describe("salary", () => {
  it("parses brazilian formats", () => {
    expect(parseSalary("R$ 2.500,00")).toBe(2500);
    expect(parseSalary("R$ 3 mil a R$ 4 mil")).toBe(3000);
    expect(parseSalary("$1,200 - $1,800 / month")).toBe(1200);
    expect(parseSalary("")).toBeNull();
  });
  it("asks low nearby and abroad", () => {
    expect(salaryAsk(job({ title: "Help desk", city: "Campinas", workplace: "onsite" }), "TI").amount).toBe(2000);
    expect(salaryAsk(job({ source: "remotive", title: "Frontend Developer", workplace: "remote", country: "Worldwide" }), "TI")).toMatchObject({ amount: 1500, currency: "USD" });
    expect(salaryAsk(job({ source: "remotive", title: "IT Support", workplace: "remote", country: "LATAM" }), "TI").amount).toBe(1200);
  });
});

describe("locations & language", () => {
  it("classifies remote and Uruguay", () => {
    expect(classifyLocation({ source: "gupy", workplace: "remote" })).toBe("remoto_br");
    expect(classifyLocation({ source: "linkedin", city: "Montevideo", country: "Uruguay", workplace: "onsite" })).toBe("exterior_presencial");
    expect(remoteAllowsBrazil("Germany")).toBe(false);
    expect(remoteAllowsBrazil("")).toBe(true);
    expect(remoteAllowsBrazil("Remote, Florida")).toBe(false);
    expect(remoteAllowsBrazil("Argentina, Brazil, Chile")).toBe(true);
    expect(classifyLocation({ source: "himalayas", workplace: "remote", country: "Argentina, Brazil, Chile" })).toBe("remoto_exterior");
    expect(classifyLocation({ source: "linkedin", workplace: "remote", country: "Brasil" })).toBe("remoto_br");
  });
  it("picks language by text then country", () => {
    expect(pickLanguage({ title: "Analista de suporte", description: "Você vai atuar com suporte técnico, com conhecimento em redes, atividades de atendimento e requisitos não obrigatórios para a vaga" })).toBe("pt");
    expect(pickLanguage({ title: "IT Support", description: "You will work with our team and we need experience with Windows and the skills to support users" })).toBe("en");
    expect(pickLanguage({ title: "Soporte técnico", description: "Buscamos persona con conocimiento en redes y experiencia de trabajo con los usuarios y las computadoras" })).toBe("es");
    expect(pickLanguage({ title: "Dev", description: "", country: "Argentina" })).toBe("es");
  });
});

describe("titleArea", () => {
  it("forces the obvious resume base", () => {
    expect(titleArea("IT Help Desk Associate (Level 1/2)")).toBe("TI");
    expect(titleArea("Auxiliar de TI")).toBe("TI");
    expect(titleArea("Assistente Administrativo")).toBe("Escritorio");
    expect(titleArea("Assistente administrativo de suporte")).toBeNull();
  });
});

describe("vaga de entrada", () => {
  it("não cai pela idade da empresa, mas vaga sem nível ainda cai", () => {
    const base = { source: "himalayas", url: "https://x", workplace: "remote" as const, country: "LATAM", description: "Our company has 10 years in the market" };
    expect(prefilter({ ...base, title: "Junior Developer" }).ok).toBe(true);
    expect(prefilter({ ...base, title: "Developer" }).ok).toBe(false);
  });
});
