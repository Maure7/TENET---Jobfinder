import { describe, expect, it } from "vitest";
import { getJob, listJobs, setStatus, upsertJob } from "../lib/db/repo";
import fs from "node:fs";
import { runCycle } from "../lib/pipeline/run";
import { isExampleProfile, loadProfile, profileForAi, profilePath } from "../lib/profile";
import { getSettings, updateSettings } from "../lib/settings";

describe("repo", () => {
  it("dedupes the same job ignoring accents and case", () => {
    const a = upsertJob({ source: "gupy", url: "https://a", title: "Analista de Suporte Técnico", company: "Evo", city: "Campinas" });
    const b = upsertJob({ source: "linkedin", url: "https://b", title: "ANALISTA DE SUPORTE TECNICO", company: "evo", city: "campinas" });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.id).toBe(a.id);
    expect(listJobs()).toHaveLength(1);
  });

  it("records status changes and applied date", () => {
    const { id } = upsertJob({ source: "gupy", url: "https://a", title: "Help Desk", company: "X" });
    setStatus(id, "aplicada");
    const j = getJob(id)!;
    expect(j.status).toBe("aplicada");
    expect(j.appliedAt).toBeTruthy();
  });
});

describe("profile & settings", () => {
  it("loads the profile and keeps documents away from the AI", () => {
    const p = loadProfile();
    expect(p.pessoal.nome_completo).toBe("João Teste Pereira");
    const ai = profileForAi(p);
    expect(ai.experiencias[0].id).toBe("exp1");
    expect(JSON.stringify(ai)).not.toContain(p.pessoal.cpf!);
  });

  it("starts from the example profile and does not run with it", async () => {
    fs.unlinkSync(profilePath());
    expect(isExampleProfile()).toBe(true);
    await expect(runCycle({ skipCollect: true })).rejects.toThrow(/perfil/);
  });

  it("merges settings with defaults", () => {
    expect(getSettings().auto).toBe(true);
    updateSettings({ auto: false });
    expect(getSettings().auto).toBe(false);
    expect(getSettings().scoreThreshold).toBe(60);
  });
});
