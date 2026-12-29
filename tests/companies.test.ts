import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/resume/pdf", () => ({ renderPdf: vi.fn(), photoDataUrl: () => undefined, closeBrowser: async () => {}, renderPage: vi.fn() }));

import { boardFromUrl, jobLinks, parseGreenhouse, parseGupyPage, parseInhire, parseRecruitCrm, placeInTitle } from "../lib/companies/boards";
import { followedCompanies, followedWithJobs, importCompanyJobs, sameCompany, saveFollowed } from "../lib/companies/follow";
import { getCompany, setCompany } from "../lib/companies";
import { seedFollowed } from "../lib/companies/seed";
import { getJob, listJobs, setStatus, upsertJob, type NewJob } from "../lib/db/repo";
import { triage } from "../lib/pipeline/run";
import { isPcdOnly } from "../lib/rules/prefilter";

const job = (title: string, id = title): NewJob => ({ source: "inhire", externalId: `x/${id}`, url: `https://x.inhire.app/vagas/${id}`, title, company: "X", country: "Brasil", workplace: "remote" });
const io = (jobs: NewJob[], desc = "Vaga para começar na área.") => ({ fetchBoard: async () => ({ name: "X", jobs }), fetchDescription: async () => desc });
const byTitle = () => Object.fromEntries(listJobs({ limit: 100 }).map((j) => [j.title, j.status]));

describe("portais", () => {
  it("reconhece o portal pelo endereço", () => {
    expect(boardFromUrl("https://softexpert.gupy.io/jobs/1")).toEqual({ portal: "gupy", slug: "softexpert" });
    expect(boardFromUrl("https://exati.inhire.app/vagas")).toEqual({ portal: "inhire", slug: "exati" });
    expect(boardFromUrl("https://boards.greenhouse.io/embed/job_board?for=jusbrasil")).toEqual({ portal: "greenhouse", slug: "jusbrasil" });
    expect(boardFromUrl("https://recruitcrm.io/jobs/applica_corp")).toEqual({ portal: "recruitcrm", slug: "applica_corp" });
    expect(boardFromUrl("https://portal.gupy.io/job-search")).toBeNull();
    expect(boardFromUrl("https://evilgupy.io.example.com/")).toBeNull();
    expect(boardFromUrl("isso não é link")).toBeNull();
  });

  it("acha vagas numa página comum pelo título do cartão e ignora o resto", () => {
    const got = jobLinks(
      [
        { text: "Confira esta vaga completa", href: "https://f.la/gerente-de-projetos-brasilia-df/", near: "Gerente de Projetos (híbrido Brasília/DF)" },
        { text: "Desenvolvedor Java (remoto)", href: "/dev-java/" },
        { text: "Serviços", href: "/servicos/" },
        { text: "Analista de TI", href: "mailto:rh@f.la" },
        { text: "Carreira", href: "https://f.la/carreira/#top" },
      ],
      "https://f.la/carreira/",
    );
    expect(got.map((g) => g.title)).toEqual(["Gerente de Projetos (híbrido Brasília/DF)", "Desenvolvedor Java (remoto)"]);
    expect(placeInTitle(got[0].title)).toEqual({ workplace: "hybrid", city: "Brasília" });
    expect(placeInTitle(got[1].title)).toEqual({ workplace: "remote", city: "" });
  });

  it("lê o mural do Recruit CRM sem contar o botão Apply", () => {
    const href = "https://recruitcrm.io/apply/1ab?source=Jobspage";
    const [j, ...rest] = parseRecruitCrm([{ text: "Java Developer", href }, { text: "Apply", href }], "Java Developer\nPresencial - Montevideo.\nApply", "APPLICA");
    expect(rest).toHaveLength(0);
    expect(j).toMatchObject({ url: "https://recruitcrm.io/apply/1ab", city: "Montevideo", country: "Uruguay", workplace: "onsite" });
  });

  it("lê Gupy, InHire e Greenhouse, e recusa página sem a lista", () => {
    const html = (p: object) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: p } })}</script>`;
    const g = parseGupyPage(html({ careerPage: { name: "S" }, jobs: [{ id: 7, title: "Dev", type: "", workplace: { workplaceType: "remote" } }] }), "s");
    expect(g.jobs[0]).toMatchObject({ externalId: "7", workplace: "remote", url: "https://s.gupy.io/jobs/7" });
    expect(() => parseGupyPage(html({}), "s")).toThrow();
    expect(() => parseInhire({}, "s")).toThrow();
    expect(parseInhire({ tenantName: "E", jobsPage: [{ jobId: "a", displayName: "Dev", workplaceType: "Hybrid" }, { jobId: "b", displayName: "X", status: "closed" }] }, "e").jobs).toHaveLength(1);
    expect(parseGreenhouse({ jobs: [{ id: 1, title: "Dev", absolute_url: "u", location: { name: "Remote" }, content: "&lt;p&gt;Oi&lt;/p&gt;" }] })[0]).toMatchObject({ description: "Oi", workplace: "remote" });
  });
});

describe("vagas exclusivas PCD", () => {
  it("só as reservadas, não as abertas a todos", () => {
    expect(isPcdOnly("Desenvolvedor Java Júnior (Exclusiva PcD)")).toBe(true);
    expect(isPcdOnly("Banco Afirmativo para Pessoas com Deficiência (TI)")).toBe(true);
    expect(isPcdOnly("Suporte Técnico, também para PCD")).toBe(false);
    expect(isPcdOnly("Desenvolvedor Júnior")).toBe(false);
  });
});

describe("empresas seguidas", () => {
  let id: number;
  beforeEach(() => {
    id = saveFollowed({ name: "X", board: { portal: "inhire", slug: "x" } });
  });

  it("mostra todas, mas só manda para a IA as que passam no filtro", async () => {
    const r = await importCompanyJobs(getCompany(id)!, triage, io([job("Desenvolvedor Júnior"), job("Gerente de TI")]));
    expect(r).toMatchObject({ created: 2, passed: 1, error: undefined });
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "avaliar", "Gerente de TI": "descartada_filtro" });
    expect(followedWithJobs()[0].jobs).toHaveLength(2);
  });

  it("falha é registrada como falha e não apaga as vagas", async () => {
    await importCompanyJobs(getCompany(id)!, triage, io([job("Desenvolvedor Júnior")]));
    const r = await importCompanyJobs(getCompany(id)!, triage, { ...io([]), fetchBoard: async () => { throw new Error("caiu"); } });
    expect(r.error).toBe("caiu");
    expect(getCompany(id)!.check_error).toBe("caiu");
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "avaliar" });
  });

  it("arquiva a que saiu do ar, preserva a enviada e reavalia a que voltou", async () => {
    const both = [job("Desenvolvedor Júnior"), job("Suporte Técnico")];
    await importCompanyJobs(getCompany(id)!, triage, io(both));
    setStatus(listJobs({ q: "Suporte" })[0].id, "aplicada");
    await importCompanyJobs(getCompany(id)!, triage, io([]));
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "arquivada", "Suporte Técnico": "aplicada" });
    await importCompanyJobs(getCompany(id)!, triage, io(both));
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "avaliar", "Suporte Técnico": "aplicada" });
  });

  it("não ressuscita vaga que você mesmo arquivou", async () => {
    await importCompanyJobs(getCompany(id)!, triage, io([job("Desenvolvedor Júnior")]));
    setStatus(listJobs()[0].id, "arquivada", "manual (painel)");
    await importCompanyJobs(getCompany(id)!, triage, io([job("Desenvolvedor Júnior")]));
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "arquivada" });
  });

  it("descrição que não abre não vai para a IA e é tentada de novo", async () => {
    const bad = { ...io([job("Desenvolvedor Júnior")]), fetchDescription: async () => { throw new Error("sem texto"); } };
    const r = await importCompanyJobs(getCompany(id)!, triage, bad);
    expect(r).toMatchObject({ passed: 0, error: "sem texto" });
    expect(byTitle()).toEqual({ "Desenvolvedor Júnior": "coletada" });
    expect((await importCompanyJobs(getCompany(id)!, triage, io([job("Desenvolvedor Júnior")]))).passed).toBe(1);
  });

  it("não duplica a vaga que a busca geral já trouxe", async () => {
    const old = upsertJob({ source: "gupy", externalId: "9", url: "u", title: "Dev Júnior", company: "Nome no Portal" });
    const r = await importCompanyJobs(getCompany(id)!, triage, io([{ source: "gupy", externalId: "9", url: "v", title: "Dev Júnior ", company: "Outro" }]));
    expect(r.ids).toEqual([old.id]);
    expect(getJob(old.id)!.companyId).toBe(id);
  });

  it("busca automática olha cada empresa uma vez por dia", () => {
    expect(followedCompanies("vencidas").map((c) => c.id)).toEqual([id]);
    setCompany(id, { checked_at: new Date().toISOString() });
    expect(followedCompanies("vencidas")).toEqual([]);
    expect(followedCompanies("todas")).toHaveLength(1);
  });

  it("não confunde empresas de nome parecido", () => {
    expect(sameCompany("SoftExpert", "SoftExpert")).toBe(true);
    expect(sameCompany("Fóton", "Foton Informática")).toBe(true);
    expect(sameCompany("Meta", "Metalúrgica Gerdau")).toBe(false);
    expect(sameCompany("Meta", "")).toBe(false);
  });

  it("a lista inicial entra uma vez só", () => {
    expect(seedFollowed()).toBeGreaterThan(20);
    const f = followedCompanies("todas").find((c) => c.name === "APPLICA Corp")!;
    setCompany(f.id, { followed: 0 });
    expect(seedFollowed()).toBe(0);
    expect(getCompany(f.id)!.followed).toBe(0);
  });
});
