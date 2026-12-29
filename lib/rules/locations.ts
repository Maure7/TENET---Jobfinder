import { normalize, type NewJob } from "../db/repo";
import { getPrefs, type City, type SearchPrefs } from "../prefs";

export type LocationClass = "casa" | "regiao" | "outra_cidade" | "remoto_br" | "remoto_exterior" | "pais_vizinho" | "exterior_presencial";

/** Classes de quem trabalha de casa. */
export const isRemoteClass = (c: string | null | undefined) => c === "remoto_br" || c === "remoto_exterior";

const BRAZIL = ["brasil", "brazil", "br"];
const URUGUAY = ["uruguay", "uruguai", "uy"];

export const HISPANIC_COUNTRIES = [
  "uruguay", "uruguai", "argentina", "chile", "paraguay", "paraguai", "bolivia", "peru", "colombia",
  "colombia", "ecuador", "equador", "venezuela", "mexico", "espana", "espanha", "spain", "costa rica",
  "panama", "guatemala", "honduras", "el salvador", "nicaragua", "republica dominicana", "dominican republic",
  "cuba", "puerto rico",
];

export function isBrazil(country: string): boolean {
  const c = normalize(country);
  return BRAZIL.includes(c) || c.includes("brasil") || c.includes("brazil");
}

export function isUruguay(country: string): boolean {
  const c = normalize(country);
  return URUGUAY.some((u) => c === u || c.includes(u));
}

const ALLOW_REMOTE = [
  "worldwide", "anywhere", "global", "latam", "latin america", "south america", "americas", "brazil", "brasil",
  "international", "world",
];
const DENY_REMOTE = [
  "us only", "usa only", "u s only", "united states only", "canada only", "uk only", "eu only", "europe only",
  "us citizens", "must reside in the us", "must be located in the us",
];

/** O texto de local de uma vaga remota permite alguém morando no Brasil? Vazio = desconhecido = permite. */
export function remoteAllowsBrazil(locationText: string): boolean {
  const t = normalize(locationText);
  if (!t) return true;
  if (DENY_REMOTE.some((d) => t.includes(d))) return false;
  if (ALLOW_REMOTE.some((a) => t.includes(a))) return true;
  // Lista de países sem o Brasil (ex.: "USA, Canada", "Germany") → não serve.
  return false;
}

/** Cidade da lista que bate com a da vaga ("Campinas e região" conta como Campinas). */
export function findCity(list: City[], city: string): City | undefined {
  const c = normalize(city);
  return c ? list.find((x) => c === x.nome || c.startsWith(`${x.nome} `)) : undefined;
}

type Where = Pick<NewJob, "city" | "state" | "country" | "workplace" | "source">;

export function classifyLocation(job: Where, prefs: SearchPrefs = getPrefs()): LocationClass {
  const city = normalize(job.city ?? "");
  const state = normalize(job.state ?? "");
  const country = job.country ?? "";
  const brazilish = !country || isBrazil(country);

  if (job.workplace === "remote") {
    const c = normalize(country);
    if (job.source === "gupy" || c === "brasil" || c === "brazil" || c === "br") return "remoto_br";
    if (!country) return job.source === "linkedin" ? "remoto_br" : "remoto_exterior";
    return "remoto_exterior";
  }

  const home = findCity(prefs.casa.cidades, city);
  if (home && (brazilish || home.pais)) return "casa";
  const near = findCity(prefs.regiao.cidades, city);
  if (near && (brazilish || near.pais)) return "regiao";
  if (country && prefs.paises.some((x) => normalize(country).includes(normalize(x)) || (isUruguay(x) && isUruguay(country)))) return "pais_vizinho";
  if (!city && !state && !country) return "remoto_br";
  if (brazilish) return "outra_cidade";
  return "exterior_presencial";
}
