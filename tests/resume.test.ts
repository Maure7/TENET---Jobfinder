import { describe, expect, it } from "vitest";
import { buildResumeModel } from "../lib/resume/build";
import { renderResumeHtml } from "../lib/resume/template";
import { loadProfile } from "../lib/profile";
import type { ResumeDoc } from "../lib/ai/tasks";

const doc = (p: Partial<ResumeDoc> = {}): ResumeDoc => ({
  headline: "IT Support | Help Desk",
  summary: "Summary text.",
  skills: [{ group: "Support", items: ["Ticketing systems"] }],
  experiences: [
    { id: "exp1", title: "IT Assistant (Help Desk L1/L2)", bullets: ["Helped 200+ users."] },
    { id: "exp99", title: "CTO at Google", bullets: ["Invented"] },
  ],
  projects: [{ id: "proj2", bullets: ["Built a map."] }, { id: "projX", bullets: ["fake"] }],
  coverLetter: "",
  ...p,
});

describe("resume model", () => {
  it("drops invented experiences/projects and keeps missing real ones", () => {
    const m = buildResumeModel(doc(), loadProfile(), "en", false);
    expect(m.experiences.map((e) => e.company)).toEqual(["Acme Tecnologia S.A.", "Loja Modelo"]);
    expect(JSON.stringify(m)).not.toContain("Google");
    expect(m.projects.map((p) => p.name)).toEqual(["Mapa do Bairro"]);
  });

  it("takes dates from the profile and translates labels", () => {
    const m = buildResumeModel(doc(), loadProfile(), "en", false);
    expect(m.experiences[0].period).toBe("Feb 2025 – present");
    expect(m.labels.experience).toBe("Experience");
    expect(m.languages).toContain("English: intermediate");
    const es = buildResumeModel(doc(), loadProfile(), "es", false);
    expect(es.labels.education).toBe("Formación");
    expect(es.education[0]).toContain("Análisis y Desarrollo");
    expect(es.courses[0]).toContain("Lógica de Programación");
  });

  it("renders photo only when asked", () => {
    const p = loadProfile();
    expect(renderResumeHtml(buildResumeModel(doc(), p, "pt", true), "data:image/png;base64,AAA")).toContain("<img");
    expect(renderResumeHtml(buildResumeModel(doc(), p, "pt", false), "data:image/png;base64,AAA")).not.toContain("<img");
  });
});
