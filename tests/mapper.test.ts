import { describe, expect, it } from "vitest";
import { mapField, pickOption, type MapContext } from "../lib/forms/mapper";
import { loadProfile } from "../lib/profile";

const ctx = (): MapContext => ({ profile: loadProfile(), job: null, salaryAsk: "R$ 2.000", coverLetter: "Carta." });
const f = (label: string, type = "text", options?: string[]) => ({ key: label, label, type, options });

describe("mapField", () => {
  it("fills identity and contact fields in pt/en/es", () => {
    const c = ctx();
    expect(mapField(f("Nome completo"), c)).toBe("João Teste Pereira");
    expect(mapField(f("First name"), c)).toBe("João");
    expect(mapField(f("Last name"), c)).toBe("Teste Pereira");
    expect(mapField(f("E-mail"), c)).toBe("joao@example.org");
    expect(mapField(f("Correo electrónico"), c)).toBe("joao@example.org");
    expect(mapField(f("CPF"), c)).toBe(c.profile.pessoal.cpf);
    expect(mapField(f("CEP"), c)).toBe("13480-000");
    expect(mapField(f("Data de nascimento"), c)).toBe("20/05/2003");
    expect(mapField(f("Data de nascimento", "date"), c)).toBe("2003-05-20");
    expect(mapField(f("LinkedIn profile"), c)).toContain("linkedin.com/in/");
  });

  it("uses salary ask and cover letter", () => {
    const c = ctx();
    expect(mapField(f("Pretensão salarial"), c)).toBe("R$ 2.000");
    expect(mapField(f("Pretensão salarial", "number"), c)).toBe("2000");
    expect(mapField(f("Carta de apresentação", "textarea"), c)).toBe("Carta.");
    // Pergunta direta merece resposta direta: vai para a IA, não recebe a carta pronta.
    expect(mapField(f("Why do you want to work here?", "textarea"), c)).toBeNull();
  });

  it("picks select options", () => {
    const c = ctx();
    expect(mapField(f("Gênero", "select", ["Selecione", "Mulher cis", "Homem cis", "Não binário"]), c)).toBe("Mulher cis");
    expect(mapField(f("Raça/Cor", "select", ["Amarela", "Branca", "Indígena", "Parda", "Preta"]), c)).toBe("Parda");
    expect(mapField(f("Você é PcD?", "radio", ["Sim", "Não"]), c)).toBe("Não");
    expect(mapField(f("Nível de inglês", "select", ["Básico", "Intermediário", "Avançado", "Fluente"]), c)).toBe("Intermediário");
    expect(mapField(f("Possui CNH?", "radio", ["Sim", "Não"]), c)).toBe("Sim");
  });

  it("returns null for unknown or empty labels and file inputs", () => {
    const c = ctx();
    expect(mapField(f("Conte sobre um desafio que você superou", "textarea"), c)).toBeNull();
    expect(mapField(f(""), c)).toBeNull();
    expect(mapField(f("Currículo", "file"), c)).toBeNull();
  });

  it("never puts personal data in a question that only looks like a field", () => {
    const c = ctx();
    for (const q of [
      "What professional project are you most proud of? Could you share details about a recent project you worked on, including your role, key responsibilities, technologies used, and the challenges you successfully addressed?",
      "Are you currently interviewing with other companies or participating in any other recruitment processes? If so, what stage have you reached?",
      "Describe your mobile development experience",
      "How would you embrace our corporate culture?",
      "Nome da empresa",
      "Company phone",
      "Telefone de emergência",
      "Account number",
    ])
      expect(mapField(f(q), c), q).toBeNull();
    expect(mapField(f("Address"), c)).toContain(c.profile.endereco.logradouro);
    expect(mapField(f("Qual é o seu endereço?"), c)).toContain(c.profile.endereco.logradouro);
  });

  it("does not confuse civil status with state, nor gender identity with RG", () => {
    const c = ctx();
    expect(mapField(f("Estado civil"), c)).toBe(c.profile.pessoal.estado_civil);
    expect(mapField(f("Identidade de gênero"), c)).toBe(c.profile.pessoal.genero);
    expect(mapField(f("Estado"), c)).toBe("SP");
    expect(mapField(f("Estado", "select", ["Bahia", "São Paulo"]), c)).toBe("São Paulo");
  });

  it("pickOption handles yes/no in other languages", () => {
    expect(pickOption("Sim", ["Yes", "No"])).toBe("Yes");
    expect(pickOption("Não", ["Sí", "No"])).toBe("No");
  });
});
