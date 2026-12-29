import { load } from "cheerio";
import { normalize, type NewJob, type Workplace } from "../db/repo";
import { politeFetch, stripHtml, UA } from "../collectors/types";
import { renderPage, type PageLink } from "../resume/pdf";

/** Onde a empresa publica vagas: um portal conhecido (com o apelido dela lá) ou a página de carreiras do site. */
export type Portal = "gupy" | "inhire" | "greenhouse" | "recruitcrm" | "pagina";
export interface Board {
  portal: Portal;
  /** Apelido no portal; em "pagina", o endereço completo. */
  slug: string;
}

export const boardUrl = (b: Board): string =>
  ({
    gupy: `https://${b.slug}.gupy.io/`,
    inhire: `https://${b.slug}.inhire.app/vagas`,
    greenhouse: `https://boards.greenhouse.io/${b.slug}`,
    recruitcrm: `https://recruitcrm.io/jobs/${b.slug}`,
    pagina: b.slug,
  })[b.portal];

/** Reconhece o portal pelo endereço. */
export function boardFromUrl(url: string): Board | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const h = u.hostname.toLowerCase();
  const seg = u.pathname.split("/").filter(Boolean);
  const sub = h.split(".")[0];
  if (h.endsWith(".gupy.io") && !["portal", "www", "login"].includes(sub)) return { portal: "gupy", slug: sub };
  if (h.endsWith(".inhire.app") && !["www", "api"].includes(sub)) return { portal: "inhire", slug: sub };
  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(h)) {
    const slug = seg[0] === "embed" ? u.searchParams.get("for") : seg[0];
    return slug ? { portal: "greenhouse", slug } : null;
  }
  if (h.endsWith("recruitcrm.io") && seg[0] === "jobs" && seg[1]) return { portal: "recruitcrm", slug: seg[1] };
  return null;
}

export function workplaceOf(text: string): Workplace {
  const t = normalize(text);
  if (/\b(hibrid[oa]|hybrid)\b/.test(t)) return "hybrid";
  if (/\b(remot[oa]s?|remote|home office)\b/.test(t)) return "remote";
  if (/\b(presencial|on ?site)\b/.test(t)) return "onsite";
  return "unknown";
}

// ---------------------------------------------------------------- Gupy
interface GupyPage {
  careerPage?: { name?: string };
  jobs?: { id: number; title: string; type: string; workplace?: { workplaceType?: string; address?: { city?: string; state?: string; country?: string } } }[];
}
const GUPY_PLACE: Record<string, Workplace> = { remote: "remote", hybrid: "hybrid", "on-site": "onsite" };

function nextData(html: string): Record<string, unknown> {
  const raw = load(html)("#__NEXT_DATA__").html();
  if (!raw) throw new Error("a página da Gupy mudou de formato");
  return JSON.parse(raw).props.pageProps;
}

export function parseGupyPage(html: string, slug: string): { name: string; jobs: NewJob[] } {
  const p = nextData(html) as GupyPage;
  if (!Array.isArray(p.jobs)) throw new Error("a página da Gupy não trouxe a lista de vagas");
  const name = p.careerPage?.name ?? "";
  return {
    name,
    jobs: p.jobs.map((j) => ({
      source: "gupy",
      externalId: String(j.id),
      url: `https://${slug}.gupy.io/jobs/${j.id}`,
      title: j.title,
      company: name,
      city: j.workplace?.address?.city ?? "",
      state: j.workplace?.address?.state ?? "",
      country: j.workplace?.address?.country || "Brasil",
      workplace: GUPY_PLACE[j.workplace?.workplaceType ?? ""] ?? "unknown",
    })),
  };
}

// ---------------------------------------------------------------- InHire
interface InhirePage {
  tenantName?: string;
  jobsPage?: { jobId: string; displayName: string; status?: string; workplaceType?: string; locationCity?: string; locationState?: string }[];
}
async function inhire<T>(slug: string, path = ""): Promise<T> {
  const res = await fetch(`https://api.inhire.app/job-posts/public/pages${path}`, { headers: { "X-Tenant": slug, "User-Agent": UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`InHire respondeu ${res.status}`);
  return (await res.json()) as T;
}

export function parseInhire(p: InhirePage, slug: string): { name: string; jobs: NewJob[] } {
  if (!Array.isArray(p.jobsPage)) throw new Error("a InHire não trouxe a lista de vagas");
  return {
    name: p.tenantName ?? "",
    jobs: p.jobsPage
      .filter((j) => !j.status || j.status === "published")
      .map((j) => ({
        source: "inhire",
        externalId: `${slug}/${j.jobId}`,
        url: `https://${slug}.inhire.app/vagas/${j.jobId}`,
        title: j.displayName.trim(),
        company: p.tenantName ?? "",
        city: j.locationCity ?? "",
        state: j.locationState ?? "",
        country: "Brasil",
        workplace: workplaceOf(j.workplaceType ?? ""),
      })),
  };
}

// ---------------------------------------------------------------- Greenhouse
interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  company_name?: string;
  location?: { name?: string };
  first_published?: string;
  content?: string;
}
export function parseGreenhouse(p: { jobs: GreenhouseJob[] }): NewJob[] {
  return p.jobs.map((j) => {
    const place = j.location?.name ?? "";
    const workplace = workplaceOf(`${place} ${j.title}`);
    const abroad = /mexic|colomb|argentin|united states|\busa?\b|portugal|spain|españa|london|singapore|chile|uruguay|romania|italy|france/i.test(place);
    return {
      source: "greenhouse",
      externalId: String(j.id),
      url: j.absolute_url,
      title: j.title,
      company: j.company_name ?? "",
      city: workplace === "remote" ? "" : place.split(/[,;|]/)[0].trim(),
      country: abroad ? place : "Brasil",
      workplace,
      // O conteúdo vem com o HTML escapado uma vez.
      description: stripHtml(load(`<x>${j.content ?? ""}</x>`)("x").text()),
      publishedAt: j.first_published ?? null,
    };
  });
}

// ---------------------------------------------------------------- Páginas lidas com navegador
const ROLE =
  /^(vaga (de |para )?)?(analista|desenvolvedor|desenvolvedora|pessoa desenvolvedora|programador|programadora|arquiteto|arquiteta|engenheir[oa]|estagio|estagiari[oa]|tecnic[oa]|suporte|assistente|auxiliar|gerente|coordenador|coordenadora|consultor|consultora|especialista|designer|product|tech lead|scrum|qa|tester|devops|dev|developer|software|front ?end|back ?end|full ?stack|help desk|service desk|trainee|jovem aprendiz|desarrollador|desarrolladora|ingenier[oa]|junior|data|banco de talentos)\b/;

/** Links que parecem vagas numa página de carreiras qualquer: o texto, o título do cartão ou o endereço começa com um cargo. */
export function jobLinks(links: PageLink[], base: string): { title: string; url: string }[] {
  const out = new Map<string, string>();
  for (const l of links) {
    let u: URL;
    try {
      u = new URL(l.href, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol)) continue;
    u.hash = "";
    if (u.toString().replace(/\/$/, "") === base.replace(/[#?].*$/, "").replace(/\/$/, "")) continue;
    const texts = [l.text, l.near ?? ""].map((t) => t.replace(/\s+/g, " ").trim());
    const slug = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "").replace(/[-_]+/g, " ");
    const title = texts.find((t) => t.length <= 120 && ROLE.test(normalize(t))) ?? (ROLE.test(normalize(slug)) ? slug[0].toUpperCase() + slug.slice(1) : null);
    if (title && !out.has(u.toString())) out.set(u.toString(), title);
  }
  return [...out].map(([url, title]) => ({ url, title })).slice(0, 60);
}

/** "Desenvolvedor Java (remoto)", "Gerente (híbrido Brasília/DF)" → modalidade e cidade. */
export function placeInTitle(title: string): { workplace: Workplace; city: string } {
  const m = title.match(/\(([^()]*)\)\s*$/);
  const workplace = workplaceOf(m?.[1] ?? title);
  const city = m && workplace !== "remote" ? m[1].replace(/h[ií]brid[oa]|presencial|\bem\b/gi, "").split("/")[0].trim() : "";
  return { workplace, city };
}

/** Mural do Recruit CRM: cada vaga tem um link com o título (e outro "Apply"). O local vem na linha de baixo. */
export function parseRecruitCrm(links: { text: string; href: string }[], text: string, company: string): NewJob[] {
  const lines = text.split("\n").map((x) => x.trim()).filter(Boolean);
  const jobs = new Map<string, NewJob>();
  for (const l of links) {
    const id = l.href.match(/\/apply\/([^/?#]+)/)?.[1];
    const title = l.text.trim();
    if (!id || jobs.has(id) || !title || /^apply$/i.test(title)) continue;
    const place = lines[lines.indexOf(title) + 1] ?? "";
    const workplace = workplaceOf(place);
    const where = place.split(" - ").slice(1).join(" - ").replace(/\.$/, "");
    jobs.set(id, {
      source: "recruitcrm",
      externalId: id,
      url: `https://recruitcrm.io/apply/${id}`,
      title,
      company,
      city: workplace === "remote" ? "" : where,
      country: workplace === "remote" ? where : /montevideo/i.test(where) ? "Uruguay" : where,
      workplace,
    });
  }
  return [...jobs.values()];
}

// ---------------------------------------------------------------- entrada única
/** Vagas abertas agora. Lança erro se a fonte falhar: falha nunca vira "nenhuma vaga". */
export async function fetchBoard(b: Board, company = ""): Promise<{ name: string; jobs: NewJob[] }> {
  if (b.portal === "gupy") return parseGupyPage(await (await politeFetch(boardUrl(b), 500)).text(), b.slug);
  if (b.portal === "inhire") return parseInhire(await inhire<InhirePage>(b.slug), b.slug);
  if (b.portal === "greenhouse") {
    const res = await politeFetch(`https://boards-api.greenhouse.io/v1/boards/${b.slug}/jobs?content=true`, 500);
    const jobs = parseGreenhouse(await res.json());
    return { name: jobs[0]?.company ?? "", jobs };
  }
  if (b.portal === "recruitcrm") {
    const p = await renderPage(boardUrl(b), "a[href*='/apply/']");
    const jobs = parseRecruitCrm(p.links, p.text, company);
    if (!jobs.length) throw new Error("o mural abriu, mas nenhuma vaga apareceu");
    return { name: company, jobs };
  }
  const p = await renderPage(b.slug);
  const found = jobLinks(p.links, p.url);
  if (!found.length) throw new Error("a página abriu, mas não reconheci nenhuma vaga nela");
  return {
    name: company,
    jobs: found.map(({ title, url }) => ({ source: "pagina", externalId: url, url, title, company, country: "Brasil", ...placeInTitle(title) })),
  };
}

/** Descrição completa de uma vaga listada sem ela. */
export async function fetchDescription(j: { source: string; url: string; externalId: string | null }): Promise<string> {
  if (j.source === "gupy") {
    const job = nextData(await (await politeFetch(j.url, 500)).text()).job as Record<string, string> | undefined;
    if (!job) throw new Error("vaga da Gupy sem descrição");
    return stripHtml([job.description, job.responsibilities, job.prerequisites, job.relevantExperiences].filter(Boolean).join("\n"));
  }
  if (j.source === "inhire") {
    const [slug, id] = (j.externalId ?? "").split("/");
    const d = await inhire<{ description?: string }>(slug, `/${id}`);
    return stripHtml(load(`<x>${(d.description ?? "").replace(/<\/(p|li|h\d|div)>|<br[^>]*>/gi, "$&\n")}</x>`)("x").text());
  }
  if (j.source === "recruitcrm") {
    const { text } = await renderPage(j.url, "text=View Job Description", 20000, "View Job Description");
    if (text.length < 400) throw new Error("a descrição da vaga não abriu");
    return text.slice(0, 12000);
  }
  if (j.source === "pagina") return (await renderPage(j.url)).text.slice(0, 12000);
  return "";
}
