import { normalize } from "../db/repo";
import { getState, setState } from "../settings";
import type { Board, Portal } from "./boards";
import { saveFollowed } from "./follow";
import { listCompanies } from "./index";

/** Lista inicial. Cada página de vagas foi aberta e conferida em 29/12/2026. */
const SEED: [name: string, website: string, portal: Portal, slug: string, why: string, country?: string][] = [
  ["Fóton Informática", "https://www.foton.la", "pagina", "https://www.foton.la/carreira/", "Software para bancos, com vagas remotas em todo o Brasil."],
  ["APPLICA Corp", "https://applicacorp.com", "recruitcrm", "applica_corp", "Consultoria de software do Uruguai, com vagas em Montevidéu e remotas na América Latina.", "Uruguai"],
  ["SoftExpert", "https://www.softexpert.com", "gupy", "softexpert", "Plataforma de gestão empresarial, com vagas remotas de desenvolvimento e suporte."],
  ["Softplan", "https://www.softplan.com.br", "gupy", "softplan", "Software para o setor público."],
  ["Zenvia", "https://zenvia.com", "gupy", "zenvia", "Plataforma de atendimento ao cliente."],
  ["DB", "https://db.tec.br", "gupy", "db", "Desenvolvimento de software sob medida."],
  ["FCamara", "https://fcamara.com.br", "gupy", "fcamara", "Consultoria de tecnologia."],
  ["Compass UOL", "https://compass.uol", "gupy", "compass", "Serviços de tecnologia e nuvem."],
  ["Invillia", "https://invillia.com", "gupy", "invillia", "Desenvolvimento de software com equipes remotas."],
  ["Spread Tecnologia", "https://spread.com.br", "gupy", "spread", "Serviços e consultoria de TI."],
  ["Inmetrics", "https://inmetrics.com", "gupy", "inmetrics", "Qualidade e operação de sistemas."],
  ["Exati", "https://exati.com/pt-br", "inhire", "exati", "Software de gestão para cidades."],
  ["V360", "https://v360.io", "inhire", "v360", "Automação fiscal."],
  ["Objective", "https://www.objective.com.br", "inhire", "objective", "Desenvolvimento de software e dados."],
  ["NTConsult", "https://ntconsultcorp.com/pt/", "inhire", "ntconsult", "Consultoria de tecnologia."],
  ["BRQ", "https://www.brq.com", "inhire", "brq", "Consultoria e desenvolvimento de software."],
  ["Luby", "https://luby.com.br", "inhire", "luby", "Engenharia de software, com vagas remotas."],
  ["Programmers", "https://www.programmers.com.br", "inhire", "programmers", "Software, dados e IA, com vagas remotas."],
  ["TQI", "https://tqi.com.br", "inhire", "tqi", "Modernização de sistemas e nuvem, com vagas remotas."],
  ["Matera", "https://www.matera.com", "inhire", "matera", "Software para o mercado financeiro."],
  ["Betha Sistemas", "https://www.betha.com.br", "inhire", "betha", "Software para gestão pública, com vagas de suporte e implantação."],
  ["Stefanini", "https://stefanini.com/pt", "gupy", "stefanini", "Serviços de TI, com muitas vagas de suporte e service desk."],
  ["Montreal", "https://montreal.com.br", "gupy", "montreal", "Serviços de TI, com vagas de suporte e desenvolvimento."],
  ["Quality Digital", "https://www.quality.com.br", "gupy", "qualitydigital", "Serviços de TI, com vagas de suporte técnico."],
  ["Positivo Tecnologia", "https://www.positivotecnologia.com.br", "gupy", "positivotecnologia", "Fabricante de computadores, com vagas de suporte técnico."],
  ["Simpress", "https://simpress.com.br", "gupy", "simpress", "Locação de equipamentos de TI, com vagas de suporte."],
  ["Hitss Brasil", "https://www.hitss.com/br/", "gupy", "globalhitss", "Serviços de TI."],
  ["Solutis", "https://www.solutis.com.br", "inhire", "solutis", "Serviços de TI, com vagas de service desk."],
];
/** Põe a lista inicial em "Seguindo" uma única vez: o que você deixar de seguir depois não volta. */
export function seedFollowed(): number {
  if (getState("followSeeded", false)) return 0;
  const rejected = new Set(listCompanies(["rejeitada"]).map((c) => normalize(c.name)));
  let n = 0;
  SEED.forEach(([name, website, portal, slug, why, country]) => {
    if (rejected.has(normalize(name))) return;
    saveFollowed({ name, website, why, country, region: country ? "" : "Brasil", board: { portal, slug } as Board });
    n++;
  });
  setState("followSeeded", true);
  return n;
}
