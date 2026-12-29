import * as cheerio from "cheerio";
import type { NewJob } from "../db/repo";
import { politeFetch, SEARCH_TERMS, stripHtml, type Collector } from "./types";

// ---------- Remotive ----------
interface RemotiveJob {
  id: number | string;
  url: string;
  title: string;
  company_name: string;
  job_type: string;
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
}

export function parseRemotive(json: { jobs: RemotiveJob[] }): NewJob[] {
  return (json.jobs ?? []).map((j) => ({
    source: "remotive",
    externalId: String(j.id),
    url: j.url,
    title: j.title,
    company: j.company_name,
    country: j.candidate_required_location ?? "",
    workplace: "remote",
    contract: j.job_type ?? "",
    salaryText: j.salary ?? "",
    currency: "USD",
    description: stripHtml(j.description),
    publishedAt: j.publication_date,
  }));
}

export const remotiveCollector: Collector = {
  name: "remotive",
  async collect() {
    const out: NewJob[] = [];
    for (const term of SEARCH_TERMS.en) {
      const res = await politeFetch(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(term)}&limit=50`, 2000);
      out.push(...parseRemotive(await res.json()));
    }
    return out;
  },
};

// ---------- Himalayas ----------
interface HimalayasJob {
  title: string;
  companyName: string;
  employmentType: string;
  minSalary: number | null;
  currency: string;
  locationRestrictions: string[];
  description: string;
  pubDate: number | string;
  applicationLink: string;
  guid: string;
}

/** Resume a lista de países: dezenas deles viram "LATAM" ou "Worldwide" quando o Brasil está dentro. */
export function regionOf(countries: string[] | null | undefined): string {
  if (!countries?.length) return "Worldwide";
  if (countries.length === 1 || !countries.includes("Brazil")) return countries.join(", ");
  return countries.some((c) => ["Germany", "Spain", "Portugal", "India", "United Kingdom"].includes(c)) ? "Worldwide" : "LATAM";
}

export function parseHimalayas(json: { jobs: HimalayasJob[] }): NewJob[] {
  return (json.jobs ?? []).map((j) => ({
    source: "himalayas",
    externalId: j.guid,
    url: j.applicationLink || j.guid,
    title: j.title,
    company: j.companyName,
    country: regionOf(j.locationRestrictions),
    workplace: "remote",
    contract: j.employmentType ?? "",
    salaryMin: j.minSalary ?? null,
    currency: j.currency || "USD",
    description: stripHtml(j.description),
    publishedAt: j.pubDate ? new Date(Number(j.pubDate) * 1000).toISOString() : null,
  }));
}

export const himalayasCollector: Collector = {
  name: "himalayas",
  async collect() {
    const out: NewJob[] = [];
    // Só vaga de início de carreira que aceita quem mora no Brasil; sem isso quase tudo vem restrito a outro país.
    for (const q of ["developer", "software engineer", "frontend", "it support", "technical support", "help desk"]) {
      for (let page = 1; page <= 2; page++) {
        const params = new URLSearchParams({ q, country: "BR", seniority: "Entry-level", page: String(page) });
        const res = await politeFetch(`https://himalayas.app/jobs/api/search?${params}`, 2000);
        const json = await res.json();
        out.push(...parseHimalayas(json));
        if (page * 20 >= (json.totalCount ?? 0)) break;
      }
    }
    return out;
  },
};

// ---------- Remote OK (exige atribuição: "fonte: Remote OK" no painel) ----------
interface RemoteOkJob {
  id?: string;
  position?: string;
  company?: string;
  location?: string;
  description?: string;
  salary_min?: number | string;
  url?: string;
  date?: string;
}

export function parseRemoteOk(json: RemoteOkJob[]): NewJob[] {
  return json
    .filter((j) => j.position && j.url)
    .map((j) => ({
      source: "remoteok",
      externalId: String(j.id),
      url: j.url!,
      title: j.position!,
      company: j.company ?? "",
      country: j.location ?? "",
      workplace: "remote",
      salaryMin: j.salary_min ? Number(j.salary_min) / 12 : null,
      currency: "USD",
      description: stripHtml(j.description ?? ""),
      publishedAt: j.date ?? null,
    }));
}

export const remoteOkCollector: Collector = {
  name: "remoteok",
  async collect() {
    const out: NewJob[] = [];
    for (const tag of ["support", "customer-support", "junior", "react", "frontend"]) {
      const res = await politeFetch(`https://remoteok.com/api?tag=${tag}`, 3000);
      out.push(...parseRemoteOk(await res.json()));
    }
    return out;
  },
};

// ---------- Jobicy (exige crédito e link para o anúncio original) ----------
interface JobicyJob {
  id: number;
  url: string;
  jobTitle: string;
  companyName: string;
  jobGeo: string;
  jobType?: string[] | string;
  jobDescription: string;
  pubDate: string;
}

export function parseJobicy(json: { jobs?: JobicyJob[] }): NewJob[] {
  return (json.jobs ?? []).map((j) => ({
    source: "jobicy",
    externalId: String(j.id),
    url: j.url,
    title: stripHtml(j.jobTitle),
    company: stripHtml(j.companyName),
    country: (j.jobGeo ?? "").replace(/\s+/g, " "),
    workplace: "remote",
    contract: [j.jobType ?? []].flat().join(", "),
    currency: "USD",
    description: stripHtml(j.jobDescription),
    publishedAt: j.pubDate ?? null,
  }));
}

export const jobicyCollector: Collector = {
  name: "jobicy",
  async collect() {
    const out: NewJob[] = [];
    for (const geo of ["latam", "brazil"]) {
      const res = await politeFetch(`https://jobicy.com/api/jobs?count=100&geo=${geo}`, 3000);
      out.push(...parseJobicy(await res.json()));
    }
    return out;
  },
};

// ---------- We Work Remotely (RSS público) ----------
export function parseWwr(xml: string): NewJob[] {
  const $ = cheerio.load(xml, { xml: true });
  return $("item")
    .toArray()
    .map((el): NewJob => {
      const it = $(el);
      const full = it.children("title").text().trim(); // "Empresa: Cargo"
      const cut = full.indexOf(": ");
      const url = it.children("guid").text().trim() || it.children("link").text().trim();
      const date = new Date(it.children("pubDate").text());
      return {
        source: "weworkremotely",
        externalId: url.split("/").pop() ?? url,
        url,
        title: cut > 0 ? full.slice(cut + 2) : full,
        company: cut > 0 ? full.slice(0, cut) : "",
        country: it.children("region").text().trim(),
        workplace: "remote",
        contract: it.children("type").text().trim(),
        currency: "USD",
        description: stripHtml(it.children("description").text()),
        publishedAt: isNaN(date.getTime()) ? null : date.toISOString(),
      };
    })
    .filter((j) => j.title && j.url);
}

export const wwrCollector: Collector = {
  name: "weworkremotely",
  async collect() {
    const out: NewJob[] = [];
    for (const cat of ["remote-customer-support-jobs", "remote-full-stack-programming-jobs", "remote-front-end-programming-jobs", "remote-back-end-programming-jobs"]) {
      const res = await politeFetch(`https://weworkremotely.com/categories/${cat}.rss`, 3000);
      out.push(...parseWwr(await res.text()));
    }
    return out;
  },
};
