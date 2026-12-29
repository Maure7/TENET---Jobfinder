import { getDb, nowIso } from "../db/client";
import { normalize, type Job, type Lang } from "../db/repo";
import { suggestCompanies, tailorResume, writeIntroEmail } from "../ai/tasks";
import { politeFetch } from "../collectors/types";
import { getPrefs } from "../prefs";
import { loadProfile } from "../profile";
import { HISPANIC_COUNTRIES, isBrazil } from "../rules/locations";
import { renderPage } from "../resume/pdf";
import { renderResumePdf } from "../pipeline/prepare";
import { createDraftFor } from "../gmail/drafts";
import { insertEmail } from "../gmail/emails";

export type CompanyStatus = "sugerida" | "aprovada" | "sem_contato" | "contatada" | "respondeu" | "rejeitada";
export const COMPANY_STATUS_LABEL: Record<CompanyStatus, string> = {
  sugerida: "Sugerida",
  aprovada: "Aprovada (buscando contato)",
  sem_contato: "Sem e-mail público",
  contatada: "E-mail preparado",
  respondeu: "Respondeu",
  rejeitada: "Rejeitada",
};

export interface Company {
  id: number;
  name: string;
  website: string;
  country: string;
  region: string;
  why: string;
  careers_url: string;
  contact_email: string;
  contact_source: string;
  status: CompanyStatus;
  created_at: string;
  followed: number;
  board: string;
  checked_at: string | null;
  check_error: string;
}

/** Regiões para pedir sugestões: home office primeiro, depois os lugares do perfil. */
export function regions(): string[] {
  const { casa, regiao, estado } = getPrefs();
  const local = [regiao.cidades.length ? `${regiao.nome} (${estado}, Brasil)` : "", casa.nome ? `${casa.nome} (${estado}, Brasil)` : ""].filter(Boolean);
  return ["Brasil, empresas com vagas remotas", ...local, ...ABROAD_REGIONS];
}

const ABROAD_REGIONS = [
  "Uruguai (Montevidéu e remoto)",
  "Estados Unidos, contratando remoto na América Latina",
  "Europa, contratando remoto na América Latina",
  "Espanha, Argentina e Chile (remoto, em espanhol)",
];

export function listCompanies(status?: CompanyStatus[]): Company[] {
  const where = status?.length ? `WHERE status IN (${status.map(() => "?").join(",")})` : "";
  return getDb().prepare(`SELECT * FROM companies ${where} ORDER BY id DESC`).all(...(status ?? [])) as Company[];
}

export function getCompany(id: number): Company | null {
  return (getDb().prepare("SELECT * FROM companies WHERE id = ?").get(id) as Company) ?? null;
}

export function setCompany(id: number, patch: Partial<Company>) {
  const keys = Object.keys(patch);
  if (keys.length) getDb().prepare(`UPDATE companies SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`).run({ ...patch, id });
}

export async function suggest(region: string, count = 10): Promise<number> {
  const exclude = listCompanies().map((c) => c.name);
  const r = await suggestCompanies(region, count, exclude, loadProfile());
  if (!r.ok) throw new Error(r.error);
  const stmt = getDb().prepare(
    "INSERT OR IGNORE INTO companies (name, website, country, region, why, status, created_at) VALUES (?, ?, ?, ?, ?, 'sugerida', ?)",
  );
  let n = 0;
  for (const c of r.data) n += stmt.run(c.name, c.website, c.country, c.region || region, c.why, nowIso()).changes;
  return n;
}

export function companyLang(country: string): Lang {
  if (!country || isBrazil(country)) return "pt";
  return HISPANIC_COUNTRIES.some((h) => normalize(country).includes(h)) ? "es" : "en";
}

// ---------------------------------------------------------------- contatos públicos
// O início ancorado e o limite de 64 mantêm a busca linear: sem isso, um bloco de 480 mil caracteres
// (talent.bairesdev.com) prendia a CPU por minutos e congelava o servidor inteiro.
const EMAIL_RE = /(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5}/gi;
const GOOD = ["rh", "recrutamento", "recrutamento.selecao", "talentos", "talent", "careers", "career", "jobs", "vagas", "people", "hr", "curriculo", "curriculos", "trabalheconosco", "selecao", "recruiting", "empleo", "rrhh", "seleccion"];
const OK = ["contato", "contact", "info", "atendimento", "hello", "ola", "comercial", "sac"];
const PATHS = ["", "/trabalhe-conosco", "/carreiras", "/careers", "/jobs", "/vagas", "/contato", "/contact", "/fale-conosco", "/contacto", "/empleo", "/institucional", "/sobre", "/quem-somos"];
const LINK_HINT = /trabalhe|carreira|career|jobs|vagas|empleo|talent|fale-conosco|contato|contact|rh\b|recrutamento/i;

/** Links da própria página que levam a carreiras/contato (um salto). Portais de vaga (Gupy, LinkedIn...) viram "página de carreiras". */
export function hintedLinks(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const href = m[1];
    if (!LINK_HINT.test(href) || href.startsWith("mailto:")) continue;
    try {
      out.add(new URL(href, base).toString());
    } catch {}
  }
  return [...out].slice(0, 8);
}
const JOB_PORTAL = /gupy\.io|linkedin\.com\/company|kenoby|solides|vagas\.com|workday|greenhouse|lever\.co|99jobs|inhire|pandape/i;

export function rootDomain(host: string): string {
  const parts = host.replace(/^www\./, "").split(".");
  const sld = ["com", "net", "org", "gov", "edu", "co"];
  return parts.length > 2 && sld.includes(parts[parts.length - 2]) ? parts.slice(-3).join(".") : parts.slice(-2).join(".");
}

/** Extrai e-mails do próprio domínio da empresa, ordenados por relevância para RH. */
export function extractEmails(html: string, domain: string): string[] {
  const found = new Set<string>();
  // "\\u003erh@x.com" em JSON embutido: desfaz o escape para não grudar no endereço.
  const text = html.replace(/\\u00([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  for (const m of text.matchAll(EMAIL_RE)) {
    const e = m[0].toLowerCase().replace(/\.$/, "");
    if (/\.(png|jpe?g|gif|svg|webp|css|js)$/.test(e)) continue;
    if (!e.endsWith("@" + domain) && !e.endsWith("." + domain)) continue;
    if (/^(noreply|no-reply|privacy|privacidade|lgpd|dpo|abuse|postmaster|webmaster)@/.test(e)) continue;
    // Exemplos de formulário ("abc@", "seuemail@", "nome@"...), não contatos reais.
    if (/^(abc|xyz|xxx|test|teste|exemplo|example|email|e-mail|seuemail|seu\.email|nome|name|user|usuario|fulano|someone|you|your)@/.test(e)) continue;
    found.add(e);
  }
  const rank = (e: string) => {
    const local = e.split("@")[0].replace(/[._-]/g, "");
    if (GOOD.some((g) => local.includes(g.replace(/[._-]/g, "")))) return 0;
    if (OK.some((g) => local.includes(g))) return 1;
    return 2;
  };
  // Só caixas de RH ou de contato geral: endereço pessoal de funcionário não é convite para currículo.
  return [...found].filter((e) => rank(e) < 2).sort((a, b) => rank(a) - rank(b));
}

/** Tempo máximo procurando e-mail num site. */
export const FIND_BUDGET_MS = 40000;

const TLS_ERROR = /CERT|UNABLE_TO|SELF_SIGNED/i;
/** HTML da página. Se o certificado do site vier incompleto (o Chrome resolve, o Node não), lê pelo Chrome, que valida. */
async function pageHtml(url: string, timeoutMs: number): Promise<{ html: string; url: string }> {
  try {
    const res = await politeFetch(url, 500, timeoutMs);
    return { html: await res.text(), url: res.url };
  } catch (e) {
    if (!TLS_ERROR.test(String((e as { cause?: { code?: string } }).cause?.code ?? ""))) throw e;
    return renderPage(url, undefined, timeoutMs);
  }
}

export async function findContacts(website: string): Promise<{ email: string; source: string; careersUrl: string }> {
  let base: URL;
  try {
    base = new URL(website.startsWith("http") ? website : `https://${website}`);
  } catch {
    return { email: "", source: "", careersUrl: "" };
  }
  const domain = rootDomain(base.host);
  let careersUrl = "";
  const queue = PATHS.map((p) => new URL(p, base.origin).toString());
  const seen = new Set<string>();
  // Prazo total, para um site lento não deixar a tela esperando por minutos.
  const deadline = Date.now() + FIND_BUDGET_MS;
  while (queue.length && seen.size < 16 && Date.now() < deadline) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    if (JOB_PORTAL.test(url)) {
      careersUrl ||= url;
      continue;
    }
    try {
      const res = await pageHtml(url, Math.max(1000, Math.min(8000, deadline - Date.now())));
      const html = res.html;
      if (!careersUrl && /carreira|trabalhe|career|jobs|vagas|empleo/i.test(url) && url !== base.origin + "/") careersUrl = res.url;
      const emails = extractEmails(html, domain);
      if (emails.length) return { email: emails[0], source: url, careersUrl };
      if (url === new URL("/", base.origin).toString() || /trabalhe|carreira|contato|contact/i.test(url)) queue.unshift(...hintedLinks(html, res.url).filter((l) => !seen.has(l)));
    } catch {
      // página não existe ou bloqueou: segue
    }
  }
  return { email: "", source: "", careersUrl };
}

/** Aprovar: procura e-mail público; com e-mail, escreve a apresentação + currículo e cria o rascunho. */
export async function approveCompany(id: number): Promise<Company> {
  const c = getCompany(id);
  if (!c) throw new Error("empresa não encontrada");
  setCompany(id, { status: "aprovada" });
  try {
    const contact = await findContacts(c.website);
    if (!contact.email) {
      setCompany(id, { status: "sem_contato", careers_url: c.careers_url || contact.careersUrl || c.website });
      return getCompany(id)!;
    }
    setCompany(id, { contact_email: contact.email, contact_source: contact.source, careers_url: c.careers_url || contact.careersUrl });
    await draftIntroEmail(id);
    return getCompany(id)!;
  } catch (e) {
    // Falhou no meio: volta para Sugeridas, para poder tentar de novo.
    if (getCompany(id)?.status === "aprovada") setCompany(id, { status: "sugerida" });
    throw e;
  }
}

/** Ao ligar o servidor: buscas interrompidas por reinício voltam para Sugeridas. */
export function resetInterruptedApprovals(): number {
  return getDb().prepare("UPDATE companies SET status = 'sugerida' WHERE status = 'aprovada'").run().changes;
}

export async function draftIntroEmail(id: number, area: "TI" | "Escritorio" = "TI"): Promise<number> {
  const c = getCompany(id)!;
  const profile = loadProfile();
  const lang = companyLang(c.country);
  const mail = await writeIntroEmail({ name: c.name, country: c.country, website: c.website, why: c.why }, profile, lang, area);
  if (!mail.ok) throw new Error(mail.error);

  // Currículo adaptado à empresa (vaga "espontânea").
  const pseudoJob = {
    id: 100000 + c.id,
    source: "empresa",
    title: area === "TI" ? "Candidatura espontânea: Suporte de TI / Help Desk / Desenvolvimento Web" : "Candidatura espontânea: Administrativo / Atendimento",
    company: c.name,
    city: "",
    state: "",
    country: c.country,
    workplace: "remote",
    contract: "",
    salaryText: "",
    description: c.why,
    lang,
    area,
  } as unknown as Job;
  let pdf: string | null = null;
  const resume = await tailorResume(pseudoJob, profile, lang, area);
  if (resume.ok) pdf = await renderResumePdf(resume.data, pseudoJob, lang, profile);

  const emailId = insertEmail({ company_id: c.id, job_id: null, kind: "intro", lang, to_addr: c.contact_email, subject: mail.data.subject, body: mail.data.body, pdf_path: pdf, parent_id: null });
  setCompany(id, { status: "contatada" });
  try {
    await createDraftFor(emailId);
  } catch {
    // Gmail fora do ar: fica "pronto" e o próximo ciclo tenta de novo.
  }
  return emailId;
}
