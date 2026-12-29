import fs from "node:fs";
import { normalize } from "./db/repo";
import { loadProfile, profilePath, type Profile } from "./profile";
import { findUf } from "./rules/uf";

/** Preferências de busca de cada pessoa. Vêm do perfil (data/perfil.json), nunca do código. */
export interface SearchPrefs {
  casa: { nome: string; cidades: City[] };
  regiao: { nome: string; cidades: City[] };
  /** Nome do estado, como a Gupy espera ("São Paulo"). */
  estado: string;
  /** Países vizinhos em que aceita trabalho presencial. */
  paises: string[];
  linkedin: string[];
  /** Em quais lugares o currículo leva foto. */
  fotoEm: string[];
  salario: { padrao: number; outraCidade: number; estagio: number; aprendiz: number; exteriorSuporte: number; exteriorDev: number };
}
export interface City {
  nome: string;
  pais: string;
}

const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((i): i is string => typeof i === "string" && !!i.trim()) : []);
const num = (x: unknown, fallback: number) => (typeof x === "number" && x > 0 ? x : fallback);

/** "Colonia|Uruguai" ou só "Campinas" (Brasil). */
function cities(x: unknown): City[] {
  return list(x).map((c) => {
    const [nome, pais = ""] = c.split("|");
    return { nome: normalize(nome), pais: pais.trim() };
  });
}

export function prefsOf(p: Profile): SearchPrefs {
  const b = p.busca ?? {};
  const s = p.pretensao_salarial;
  const [exteriorSuporte, exteriorDev] = Array.isArray(s.exterior_remoto_usd_mes) ? s.exterior_remoto_usd_mes : [];
  const estado = findUf(p.endereco.estado)?.nome ?? p.endereco.estado;
  return {
    casa: { nome: b.casa?.nome || p.endereco.cidade, cidades: cities(b.casa?.cidades ?? [p.endereco.cidade]) },
    regiao: { nome: b.regiao?.nome || "Sua região", cidades: cities(b.regiao?.cidades) },
    estado,
    paises: list(b.paises_presencial),
    linkedin: b.linkedin ? list(b.linkedin) : [`${p.endereco.cidade}, ${estado}, Brasil`],
    fotoEm: list(b.foto_em),
    salario: {
      padrao: num(s.brasil_padrao_brl, 2000),
      outraCidade: num(s.outra_cidade_minimo_brl, 4000),
      estagio: num(s.estagio_brl, 1200),
      aprendiz: num(s.aprendiz_brl, 800),
      exteriorSuporte: num(exteriorSuporte, 1200),
      exteriorDev: num(exteriorDev, 1500),
    },
  };
}

let cache: { key: string; prefs: SearchPrefs } | null = null;

/** Lê o perfil só quando o arquivo muda: isto roda para cada vaga coletada. */
export function getPrefs(): SearchPrefs {
  const profile = () => loadProfile();
  if (!fs.existsSync(profilePath())) return prefsOf(profile());
  const st = fs.statSync(profilePath());
  const key = `${profilePath()}:${st.mtimeMs}:${st.size}`;
  if (cache?.key !== key) cache = { key, prefs: prefsOf(profile()) };
  return cache.prefs;
}
