import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseGupy } from "../lib/collectors/gupy";
import { parseLinkedInDetail, parseLinkedInSearch } from "../lib/collectors/linkedin";
import { parseHimalayas, parseJobicy, parseRemoteOk, parseRemotive, parseWwr, regionOf } from "../lib/collectors/remote";
import { collectAll } from "../lib/collectors";
import { matchesFocus } from "../lib/collectors/abroad";

const fx = (f: string) => fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8");

describe("collectors parsing", () => {
  it("parses Gupy", () => {
    const jobs = parseGupy(JSON.parse(fx("gupy.json")));
    expect(jobs.length).toBeGreaterThan(0);
    expect(jobs[0]).toMatchObject({ source: "gupy", country: "Brasil" });
    expect(jobs[0].url).toMatch(/^https:\/\/.+gupy\.io\/job\//);
    expect(["onsite", "hybrid", "remote"]).toContain(jobs[0].workplace);
  });

  it("parses LinkedIn search cards and detail", () => {
    const jobs = parseLinkedInSearch(fx("linkedin.html"), "onsite");
    expect(jobs.length).toBeGreaterThan(3);
    expect(jobs[0].externalId).toMatch(/^\d+$/);
    expect(jobs[0].title.length).toBeGreaterThan(3);
    expect(jobs[0].url).toContain("linkedin.com/jobs/view");
    const d = parseLinkedInDetail(fx("linkedin_job.html"));
    expect(d.description.length).toBeGreaterThan(100);
  });

  it("parses remote boards", () => {
    const r = parseRemotive(JSON.parse(fx("remotive.json")));
    expect(r[0]).toMatchObject({ source: "remotive", workplace: "remote" });
    const h = parseHimalayas(JSON.parse(fx("himalayas.json")));
    expect(h[0].country).toBeTruthy();
    const ok = parseRemoteOk(JSON.parse(fx("remoteok.json")));
    expect(ok.every((j) => j.title && j.url)).toBe(true);
  });

  it("isolates a failing source", async () => {
    const res = await collectAll({ gupy: false, linkedin: false, remotive: false, himalayas: false, remoteok: false, jobicy: false, weworkremotely: false });
    expect(res).toEqual([]);
  });
});

describe("vagas remotas no exterior", () => {
  it("resume a lista de países", () => {
    expect(regionOf([])).toBe("Worldwide");
    expect(regionOf(["Brazil"])).toBe("Brazil");
    expect(regionOf(["Argentina", "Brazil", "Mexico"])).toBe("LATAM");
    expect(regionOf(["Brazil", "Germany", "India"])).toBe("Worldwide");
    expect(regionOf(["United States", "Canada"])).toBe("United States, Canada");
  });

  it("lê Jobicy e We Work Remotely", () => {
    const j = parseJobicy({ jobs: [{ id: 1, url: "https://jobicy.com/jobs/1", jobTitle: "Support &amp; IT Engineer", companyName: "X", jobGeo: "LATAM,  Canada", jobType: ["Full-Time"], jobDescription: "<p>Hi</p>", pubDate: "2026-12-20T00:00:00+00:00" }] });
    expect(j[0]).toMatchObject({ source: "jobicy", title: "Support & IT Engineer", country: "LATAM, Canada", contract: "Full-Time", workplace: "remote" });
    const w = parseWwr("<rss><channel><title>WWR</title><item><title>Acme: Junior Dev &amp; QA</title><region>Anywhere in the World</region><type>Full-Time</type><description>&lt;p&gt;Oi&lt;/p&gt;</description><pubDate>Mon, 21 Dec 2026 03:14:30 +0000</pubDate><guid>https://weworkremotely.com/remote-jobs/acme-junior</guid></item></channel></rss>");
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ company: "Acme", title: "Junior Dev & QA", externalId: "acme-junior", description: "Oi" });
  });

  it("separa dev de suporte de TI e deixa atendimento de fora", () => {
    expect(matchesFocus("Junior Full-Stack Developer", "dev")).toBe(true);
    expect(matchesFocus("Junior Full-Stack Developer", "suporte")).toBe(false);
    expect(matchesFocus("Technical Support Engineer I", "suporte")).toBe(true);
    expect(matchesFocus("IT Help Desk Associate", "suporte")).toBe(true);
    expect(matchesFocus("Customer Support Representative", "ambos")).toBe(false);
    expect(matchesFocus("Business Development Representative", "ambos")).toBe(false);
  });
});
