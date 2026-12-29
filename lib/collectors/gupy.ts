import type { NewJob, Workplace } from "../db/repo";
import { getPrefs } from "../prefs";
import { getSettings } from "../settings";
import { politeFetch, SEARCH_TERMS, stripHtml, type Collector } from "./types";

interface GupyJob {
  id: number;
  name: string;
  description: string;
  careerPageName: string;
  type: string;
  publishedDate: string;
  workplaceType: string;
  city: string;
  state: string;
  country?: string;
  jobUrl: string;
}

const WORKPLACE: Record<string, Workplace> = { "on-site": "onsite", hybrid: "hybrid", remote: "remote" };
const CONTRACT: Record<string, string> = {
  vacancy_type_effective: "CLT",
  vacancy_type_internship: "Estágio",
  vacancy_type_apprentice: "Jovem Aprendiz",
  vacancy_type_temporary: "Temporário",
  vacancy_type_associate: "PJ",
  vacancy_type_talent_pool: "Banco de talentos",
  vacancy_legal_entity: "PJ",
};

export function parseGupy(json: { data: GupyJob[] }): NewJob[] {
  return (json.data ?? []).map((j) => ({
    source: "gupy",
    externalId: String(j.id),
    url: j.jobUrl,
    title: j.name,
    company: j.careerPageName,
    city: j.city ?? "",
    state: j.state ?? "",
    country: j.workplaceType === "remote" ? "Brasil" : j.country || "Brasil",
    workplace: WORKPLACE[j.workplaceType] ?? "unknown",
    contract: CONTRACT[j.type] ?? j.type ?? "",
    description: stripHtml(j.description ?? ""),
    publishedAt: j.publishedDate,
  }));
}

const BASE = "https://portal.gupy.io/api/job-search/jobs";

export const gupyCollector: Collector = {
  name: "gupy",
  async collect() {
    const out: NewJob[] = [];
    const full = new Set<string>(); // termos com mais de uma página de vagas remotas
    const state = `state=${encodeURIComponent(getPrefs().estado)}`;
    // Home office primeiro e com o dobro de páginas: se a Gupy cair no meio, o que importa mais já veio.
    const remote = ["workplaceType=remote&offset=0", "workplaceType=remote&offset=50"];
    const filters = getSettings().remoteFirst ? [...remote, `${state}&offset=0`] : [`${state}&offset=0`, remote[0]];
    for (const f of filters) {
      for (const term of SEARCH_TERMS.pt) {
        if (f === remote[1] && !full.has(term)) continue;
        const res = await politeFetch(`${BASE}?jobName=${encodeURIComponent(term)}&limit=50&${f}`, 1500);
        const jobs = parseGupy(await res.json());
        if (f === remote[0] && jobs.length >= 50) full.add(term);
        out.push(...jobs);
      }
    }
    return out;
  },
};
