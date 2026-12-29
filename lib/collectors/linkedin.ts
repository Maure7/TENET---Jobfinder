import * as cheerio from "cheerio";
import type { NewJob, Workplace } from "../db/repo";
import { getPrefs } from "../prefs";
import { getSettings } from "../settings";
import { politeFetch, SEARCH_TERMS, stripHtml, type Collector } from "./types";

/** Busca pública do LinkedIn (sem login, sem conta — nenhum risco para o perfil do usuário). */
const SEARCH = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";
const DETAIL = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/";

export function parseLinkedInSearch(html: string, workplace: Workplace): NewJob[] {
  const $ = cheerio.load(html);
  const out: NewJob[] = [];
  $(".base-card").each((_, el) => {
    const card = $(el);
    const urn = card.attr("data-entity-urn") ?? "";
    const id = urn.split(":").pop() ?? "";
    const href = (card.find("a.base-card__full-link").attr("href") ?? "").split("?")[0];
    const title = card.find(".base-search-card__title").text().trim();
    if (!id || !title) return;
    const company = card.find(".base-search-card__subtitle").text().trim();
    const loc = card.find(".job-search-card__location").text().trim();
    const parts = loc
      .replace(/\s+e regi[aã]o$/i, "")
      .replace(/\s+(metropolitan area|area metropolitana|y alrededores)$/i, "")
      .split(",")
      .map((s) => s.trim());
    const country = parts.length >= 3 ? parts[2] : parts.length === 1 && !/brasil|brazil/i.test(parts[0]) ? "" : "Brasil";
    out.push({
      source: "linkedin",
      externalId: id,
      url: href || `https://www.linkedin.com/jobs/view/${id}`,
      title,
      company,
      city: parts.length >= 2 || !/^(brasil|brazil)$/i.test(parts[0]) ? parts[0] : "",
      state: parts.length >= 2 ? parts[1] : "",
      country: /brasil|brazil/i.test(loc) ? "Brasil" : country,
      workplace,
      publishedAt: card.find("time").attr("datetime") ?? null,
    });
  });
  return out;
}

export function parseLinkedInDetail(html: string): { description: string; contract: string } {
  const $ = cheerio.load(html);
  const description = stripHtml($(".description__text").html() ?? "");
  let contract = "";
  $(".description__job-criteria-item").each((_, el) => {
    const h = $(el).find(".description__job-criteria-subheader").text().trim().toLowerCase();
    const v = $(el).find(".description__job-criteria-text").text().trim();
    if (/tipo de emprego|employment type/.test(h)) contract = v;
  });
  return { description, contract };
}

export async function fetchLinkedInDetail(externalId: string) {
  const res = await politeFetch(DETAIL + externalId, 3000);
  return parseLinkedInDetail(await res.text());
}

interface Query {
  location: string;
  wt: string;
  workplace: Workplace;
  terms: string[];
}

const TERMS = ["suporte técnico", "help desk", "desenvolvedor júnior", "desenvolvedor react", "auxiliar administrativo", "assistente administrativo"];
const REMOTE_TERMS = [...TERMS, "service desk", "estágio desenvolvimento", "estágio suporte ti", "atendimento ao cliente"];

/** Home office no Brasil todo; presencial e híbrido só nos lugares que o perfil lista. */
export function linkedinQueries(places: string[], remoteFirst: boolean): Query[] {
  const remote: Query = { location: "Brasil", wt: "2", workplace: "remote", terms: remoteFirst ? REMOTE_TERMS : TERMS };
  const local = places.flatMap((location): Query[] => [
    { location, wt: "3", workplace: "hybrid", terms: TERMS },
    { location, wt: "1", workplace: "onsite", terms: TERMS },
  ]);
  return remoteFirst ? [remote, ...local] : [...local, remote];
}

export const linkedinCollector: Collector = {
  name: "linkedin",
  async collect() {
    const out: NewJob[] = [];
    let blocked = 0;
    for (const q of linkedinQueries(getPrefs().linkedin, getSettings().remoteFirst)) {
      for (const term of q.terms) {
        const params = new URLSearchParams({ keywords: term, location: q.location, start: "0", f_TPR: "r1209600", f_WT: q.wt });
        // LinkedIn devolve 429 de vez em quando: espera e tenta mais uma vez; 3 bloqueios seguidos encerram.
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await politeFetch(`${SEARCH}?${params}`, 5000);
            out.push(...parseLinkedInSearch(await res.text(), q.workplace));
            blocked = 0;
            break;
          } catch (e) {
            if (!String(e).includes("429")) break;
            if (++blocked >= 3) return out;
            await new Promise((r) => setTimeout(r, 20000));
          }
        }
      }
    }
    return out;
  },
};

export { SEARCH_TERMS };
