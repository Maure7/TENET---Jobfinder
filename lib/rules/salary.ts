import { normalize, type Area, type NewJob } from "../db/repo";
import { getPrefs } from "../prefs";
import { dailyHours, jobKind, KIND_LABEL, type JobKind } from "./kind";
import { classifyLocation, findCity, isUruguay } from "./locations";

export interface SalaryAsk {
  amount: number | null;
  currency: "BRL" | "USD" | "EUR" | "UYU";
  note: string;
  kind?: JobKind;
}

/** Extrai o menor valor de um texto de salário ("R$ 2.500,00", "R$ 3 mil", "$1,200/month"). */
export function parseSalary(text: string): number | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const nums: number[] = [];
  const re = /(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s*(mil|k)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    let n = Number(m[1].replace(/[.,]/g, ""));
    if (m[3]) n *= 1000;
    if (n >= 300) nums.push(n);
  }
  return nums.length ? Math.min(...nums) : null;
}

const DEV_WORDS = ["desenvolvedor", "developer", "programador", "desarrollador", "engineer", "front", "back", "full", "mobile", "react", "flutter", "software"];

export function isDevTitle(title: string): boolean {
  const t = normalize(title);
  return DEV_WORDS.some((w) => t.includes(w));
}

type SalaryJob = Pick<NewJob, "city" | "state" | "country" | "workplace" | "source" | "title" | "currency" | "contract" | "description" | "salaryText" | "salaryMin">;

/** Pagamento mensal em reais que o próprio anúncio informa. */
export function announcedBrl(job: Pick<SalaryJob, "currency" | "description" | "salaryText" | "salaryMin">): number | null {
  const ok = (n: number | null | undefined) => (n != null && n >= 400 && n <= 15000 ? Math.round(n) : null);
  if (job.salaryMin && job.currency === "BRL") return ok(job.salaryMin);
  if (/R\$/.test(job.salaryText ?? "")) return ok(parseSalary(job.salaryText!));
  const m = (job.description ?? "").match(/\b(?:sal[áa]rio|remunera[çc][ãa]o|bolsa(?![ -]?(?:de )?estudo))\b[^.\n$]{0,40}R\$\s*(\d[\d.,]*(?:\s*mil)?)/i);
  return m ? ok(parseSalary(m[1])) : null;
}

const round50 = (n: number) => Math.round(n / 50) * 50;

/**
 * Pretensão pelo lado baixo, conforme a vaga. Ordem: o que o anúncio paga; depois o tipo
 * (aprendiz recebe por hora sobre o salário mínimo, estágio recebe bolsa); depois o lugar.
 */
export function salaryAsk(job: SalaryJob, area: Area | null): SalaryAsk {
  const prefs = getPrefs();
  const s = prefs.salario;
  const loc = classifyLocation(job, prefs);
  const kind = jobKind(job);
  const brl = (amount: number, note: string): SalaryAsk => ({ amount, currency: "BRL", note, kind });

  if (loc === "exterior_presencial") return { amount: null, currency: "USD", note: "Fora do escopo", kind };
  if (loc === "remoto_exterior") {
    const base = area === "TI" && isDevTitle(job.title) ? s.exteriorDev : s.exteriorSuporte;
    const currency = job.currency === "EUR" ? "EUR" : "USD";
    if (kind !== "emprego") return { amount: round50((base * 2) / 3), currency, note: `${KIND_LABEL[kind]} remoto no exterior: abaixo da faixa júnior`, kind };
    return { amount: base, currency, note: "Contractor remoto, faixa júnior LATAM pelo lado baixo", kind };
  }
  const country = findCity([...prefs.casa.cidades, ...prefs.regiao.cidades], job.city ?? "")?.pais || (loc === "pais_vizinho" ? job.country ?? "" : "");
  if (country) return { amount: null, currency: isUruguay(country) ? "UYU" : "USD", note: `${country}: estimativa baixa, perto do piso local`, kind };

  const paid = announcedBrl(job);
  if (paid) return brl(paid, "Valor que a própria vaga anuncia");
  const hours = dailyHours(job.description ?? "");
  if (kind === "aprendiz") {
    const h = hours && hours <= 6 ? hours : 4;
    return brl(round50((s.aprendiz * h) / 4), `Jovem aprendiz de ${h} h por dia: proporcional ao salário mínimo`);
  }
  if (kind === "estagio") {
    const h = hours && hours <= 6 ? hours : 6;
    const base = area === "Escritorio" ? s.estagio * 0.85 : s.estagio;
    return brl(round50((base * h) / 6), `Estágio de ${h} h por dia: valor de bolsa, não de salário`);
  }
  if (loc === "outra_cidade") return brl(s.outraCidade, "Exige mudança de cidade: seu mínimo para mudar");
  return brl(s.padrao, "Seu pedido padrão");
}

export function formatSalaryAsk(s: SalaryAsk): string {
  if (s.amount == null) return `${s.currency} (a estimar)`;
  const sym = { BRL: "R$", USD: "US$", EUR: "€", UYU: "$U" }[s.currency];
  return `${sym} ${s.amount.toLocaleString("pt-BR")}${s.currency === "BRL" || s.currency === "UYU" ? "" : "/mês"}`;
}
