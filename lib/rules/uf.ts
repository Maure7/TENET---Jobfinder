import { normalize } from "../db/repo";

const UF: [sigla: string, nome: string][] = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"], ["CE", "Ceará"], ["DF", "Distrito Federal"],
  ["ES", "Espírito Santo"], ["GO", "Goiás"], ["MA", "Maranhão"], ["MT", "Mato Grosso"], ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"],
  ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"], ["PE", "Pernambuco"], ["PI", "Piauí"], ["RJ", "Rio de Janeiro"],
  ["RN", "Rio Grande do Norte"], ["RS", "Rio Grande do Sul"], ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"],
  ["SP", "São Paulo"], ["SE", "Sergipe"], ["TO", "Tocantins"],
];

/** Aceita "SP" ou "São Paulo". null = não é um estado brasileiro. */
export function findUf(text: string): { sigla: string; nome: string } | null {
  const t = normalize(text);
  const hit = UF.find(([s, n]) => normalize(s) === t || normalize(n) === t);
  return hit ? { sigla: hit[0], nome: hit[1] } : null;
}
