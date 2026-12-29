import { normalize } from "../db/repo";

export type AbroadFocus = "dev" | "suporte" | "ambos";
export const isAbroadFocus = (x: unknown): x is AbroadFocus => x === "dev" || x === "suporte" || x === "ambos";

/** Portais que só publicam vaga remota internacional. */
export const ABROAD_SOURCES = ["himalayas", "jobicy", "weworkremotely", "remoteok", "remotive"];

const DEV = /\b(developer|desenvolvedora?|desarrolladora?|programmer|programadora?|software|front ?end|back ?end|full ?stack|web|mobile|react|node|javascript|typescript|python|java|php|flutter|devops|qa)\b/;
const SUPPORT =
  /\b(it support|help ?desk|service ?desk|desktop support|(tech|technical|application|applications|software|systems?|linux|network|product|l1|tier 1) support|support (engineer|technician|analyst)|(it|support) (technician|specialist|analyst|associate|assistant)|suporte|soporte|mesa de ayuda|data ?center|sysadmin)\b/;
// "Customer Support" puro é atendimento, não TI.
const NOT_IT = /\b(customer|client|player|sales|phone|executive) (support|service|success)\b/;

export function matchesFocus(title: string, focus: AbroadFocus): boolean {
  const t = normalize(title);
  const support = SUPPORT.test(t) && !NOT_IT.test(t);
  const dev = DEV.test(t) && !support;
  return focus === "dev" ? dev : focus === "suporte" ? support : dev || support;
}
