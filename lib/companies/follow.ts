import { getDb, nowIso } from "../db/client";
import { findByExternal, getJob, listEvents, listJobs, normalize, setStatus, updateJob, upsertJob, type Job, type JobStatus } from "../db/repo";
import { renderPage } from "../resume/pdf";
import { boardFromUrl, boardUrl, fetchBoard, fetchDescription, jobLinks, type Board, type Portal } from "./boards";
import { getCompany, listCompanies, setCompany, type Company } from "./index";

export const boardOf = (c: Pick<Company, "board">): Board | null => {
  const i = c.board.indexOf(":");
  return i > 0 ? { portal: c.board.slice(0, i) as Portal, slug: c.board.slice(i + 1) } : null;
};
export const boardKey = (b: Board) => `${b.portal}:${b.slug}`;

const DAY = 20 * 3600_000; // um pouco menos de um dia, para não escorregar de horário

export function followedCompanies(which: number[] | "todas" | "vencidas"): Company[] {
  return listCompanies().filter((c) => {
    if (!c.followed) return false;
    if (which === "todas") return true;
    if (Array.isArray(which)) return which.includes(c.id);
    return !!c.board && (!c.checked_at || Date.now() - new Date(c.checked_at).getTime() > DAY);
  });
}

/** Motivo gravado quando a vaga some da página; se ela voltar, é reavaliada. */
export const LEFT = "saiu da página de vagas da empresa";

/** Etapas que somem quando a vaga sai da página da empresa. Candidaturas enviadas ficam. */
const LISTED: JobStatus[] = ["coletada", "avaliar", "preparar", "pronta", "erro_ia", "descartada_filtro", "descartada_nota"];

/** Traz as vagas da página da empresa. Todas entram no banco; o filtro só decide quais a IA avalia. */
export async function importCompanyJobs(
  c: Company,
  triage: (j: Job) => boolean,
  io = { fetchBoard, fetchDescription },
): Promise<{ ids: number[]; created: number; passed: number; error?: string }> {
  const board = boardOf(c);
  const done = (error = "") => setCompany(c.id, { checked_at: nowIso(), check_error: error });
  if (!board) {
    const error = "Ainda não sei onde esta empresa publica vagas. Informe o link da página de vagas.";
    done(error);
    return { ids: [], created: 0, passed: 0, error };
  }
  try {
    const { jobs } = await io.fetchBoard(board, c.name);
    const ids: number[] = [];
    let created = 0;
    let passed = 0;
    let detailError = "";
    for (const nj of jobs) {
      // Na Gupy o nome do portal evita duplicar a vaga que a busca geral já trouxe; nos outros vale o nome que você segue.
      const known = nj.externalId ? findByExternal(nj.source, nj.externalId) : null;
      const r = known ? { id: known, created: false } : upsertJob({ ...nj, company: (nj.source === "gupy" && nj.company) || c.name });
      ids.push(r.id);
      updateJob(r.id, { companyId: c.id });
      if (r.created) created++;
      const j = getJob(r.id)!;
      const back = j.status === "arquivada" && listEvents(j.id).some((e) => e.type === "arquivada" && e.detail === LEFT);
      // Vaga nova, que voltou ao ar, ou que ficou para trás porque a leitura falhou da última vez.
      if (!r.created && !back && j.status !== "coletada") continue;
      if (!triage(j)) continue;
      if (!j.description) {
        try {
          updateJob(j.id, { description: await io.fetchDescription(j) });
        } catch (e) {
          detailError ||= e instanceof Error ? e.message : String(e);
          setStatus(j.id, "coletada", "não consegui ler a descrição");
          continue;
        }
        if (!triage(getJob(j.id)!)) continue;
      }
      passed++;
    }
    for (const j of listJobs({ companyId: c.id, status: LISTED, limit: 5000 })) {
      if (!ids.includes(j.id)) setStatus(j.id, "arquivada", LEFT);
    }
    done(detailError && `Li a lista, mas algumas descrições falharam: ${detailError}`);
    return { ids, created, passed, error: detailError || undefined };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    done(error);
    return { ids: [], created: 0, passed: 0, error };
  }
}

/** O nome no portal é mesmo desta empresa? Evita pegar outra de apelido parecido. */
export function sameCompany(asked: string, found: string): boolean {
  const a = normalize(asked);
  const b = normalize(found);
  if (!a || !b) return false;
  return ` ${b} `.includes(` ${a} `) || (b.length >= 3 && ` ${a} `.includes(` ${b} `));
}

/** Descobre onde a empresa publica vagas: pelo link, pelo site ou, só com o nome, tentando Gupy e InHire. */
export async function discoverBoard(name: string, link: string): Promise<Board | null> {
  if (link) {
    const direct = boardFromUrl(link);
    if (direct) return direct;
    const page = await renderPage(link);
    const known = page.links.map((l) => boardFromUrl(l.href)).find(Boolean);
    if (known) return known;
    if (jobLinks(page.links, page.url).length) return { portal: "pagina", slug: page.url };
    const host = new URL(page.url).hostname.replace(/^www\./, "");
    const careers = page.links.find((l) => /carreira|trabalhe|careers?\b|vagas|jobs\b|empleo/i.test(`${l.text} ${l.href}`) && l.href.includes(host) && l.href.split("#")[0] !== page.url.split("#")[0]);
    if (!careers) return null;
    const next = await renderPage(careers.href);
    const deeper = next.links.map((l) => boardFromUrl(l.href)).find(Boolean);
    if (deeper) return deeper;
    return jobLinks(next.links, next.url).length ? { portal: "pagina", slug: next.url } : null;
  }
  const n = normalize(name);
  const slugs = [...new Set([n.replace(/ /g, ""), n.replace(/ /g, "-")])].filter((x) => /^[a-z0-9-]{2,}$/.test(x));
  for (const slug of slugs) {
    for (const portal of ["gupy", "inhire"] as const) {
      try {
        const r = await fetchBoard({ portal, slug });
        if (sameCompany(name, r.name)) return { portal, slug };
      } catch {
        // não existe nesse portal
      }
    }
  }
  return null;
}

export function saveFollowed(c: { name: string; website?: string; country?: string; region?: string; why?: string; board?: Board | null }): number {
  const db = getDb();
  const same = listCompanies().find((x) => normalize(x.name) === normalize(c.name));
  const id =
    same?.id ??
    Number(
      db
        .prepare("INSERT INTO companies (name, website, country, region, why, status, created_at) VALUES (?, ?, ?, ?, ?, 'sugerida', ?)")
        .run(c.name.trim(), c.website ?? "", c.country ?? "Brasil", c.region ?? "", c.why ?? "", nowIso()).lastInsertRowid,
    );
  const patch: Partial<Company> = { followed: 1 };
  if (c.board) Object.assign(patch, { board: boardKey(c.board), careers_url: boardUrl(c.board) });
  if (same && !same.website && c.website) patch.website = c.website;
  setCompany(id, patch);
  return id;
}

/** Seguir pelo painel: nome e, se tiver, o link do site ou da página de vagas. */
export async function follow(name: string, link: string): Promise<{ company: Company; found: boolean }> {
  const clean = name.trim();
  if (clean.length < 2) throw new Error("Escreva o nome da empresa.");
  const url = link.trim() && !/^https?:\/\//i.test(link.trim()) ? `https://${link.trim()}` : link.trim();
  let board: Board | null;
  try {
    board = await discoverBoard(clean, url);
  } catch (e) {
    throw new Error(`Não consegui abrir esse link: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}`);
  }
  const id = saveFollowed({ name: clean, website: board && boardFromUrl(url) ? "" : url, board });
  return { company: getCompany(id)!, found: !!board };
}

/** Empresas seguidas com as vagas abertas, as que combinam primeiro. */
export function followedWithJobs() {
  return listCompanies()
    .filter((c) => c.followed)
    .sort((a, b) => a.id - b.id)
    .map((c) => ({
      ...c,
      jobs: listJobs({ companyId: c.id, limit: 1000, orderBy: "score" })
        .filter((j) => j.status !== "arquivada")
        .map((j) => ({ id: j.id, title: j.title, city: j.city, country: j.country, workplace: j.workplace, status: j.status, score: j.score, reason: j.reason, url: j.url })),
    }));
}
