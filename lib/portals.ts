import { getDb } from "./db/client";

export interface Portal {
  id: string;
  name: string;
  url: string;
  /** O que a pessoa vê lá. */
  what: string;
}

/** Onde cada portal mostra as etapas. Todos pedem o login da própria pessoa. */
export const PORTALS: Portal[] = [
  { id: "gupy", name: "Gupy", url: "https://portal.gupy.io/my-applications", what: "Minhas candidaturas: etapa atual, testes pendentes e mensagens da empresa." },
  { id: "linkedin", name: "LinkedIn", url: "https://www.linkedin.com/my-items/saved-jobs/?cardType=APPLIED", what: "Vagas em que você se candidatou e se a empresa já viu seu currículo." },
  { id: "himalayas", name: "Himalayas", url: "https://himalayas.app/applications", what: "Quadro com as vagas remotas salvas e enviadas." },
  { id: "indeed", name: "Indeed", url: "https://myjobs.indeed.com/applied", what: "Meus empregos: candidaturas enviadas e respostas." },
  { id: "greenhouse", name: "Greenhouse", url: "https://my.greenhouse.io", what: "Candidaturas em empresas que usam o Greenhouse, comum em vagas do exterior." },
  { id: "ciee", name: "CIEE", url: "https://portal.ciee.org.br/", what: "Estágio e jovem aprendiz: entre com o seu login para ver os processos." },
];

/** Quantas candidaturas saíram por cada portal e quantas ainda estão andando. */
export function portalsWithCounts() {
  const rows = getDb()
    .prepare("SELECT source, COUNT(*) sent, SUM(status IN ('aplicada','em_analise','teste','entrevista','oferta')) active FROM jobs WHERE applied_at IS NOT NULL GROUP BY source")
    .all() as { source: string; sent: number; active: number }[];
  const by = new Map(rows.map((r) => [r.source, r]));
  return PORTALS.map((p) => ({ ...p, sent: by.get(p.id)?.sent ?? 0, active: by.get(p.id)?.active ?? 0 }));
}
