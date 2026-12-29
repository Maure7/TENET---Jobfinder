import { normalize, type Job } from "../db/repo";
import type { Profile } from "../profile";
import { findUf } from "../rules/uf";

export interface FormField {
  key: string;
  label: string;
  type: string; // text | email | tel | number | date | select | radio | checkbox | textarea | file
  options?: string[];
  required?: boolean;
  group?: string; // pergunta do bloco, em caixas de marcar
  hint?: string; // instrução ao lado do campo ("até 100 palavras")
  maxLength?: number;
  context?: string; // texto em volta do campo, no Completar inteligente
  avoid?: string; // resposta atual, quando o usuário pede outra versão
}

export interface MapContext {
  profile: Profile;
  job: Job | null;
  salaryAsk: string | null;
  coverLetter: string | null;
}

type Rule = { re: RegExp; max?: number; own?: boolean; value: (c: MapContext, f: FormField) => string | null };

const p = (c: MapContext) => c.profile;
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

function splitName(full: string) {
  const parts = full.split(" ");
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

function brDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function level(c: MapContext, lang: string): string | null {
  return c.profile.idiomas.find((i) => normalize(i.idioma).startsWith(lang))?.nivel ?? null;
}

/** Listas trazem o estado por extenso ou só a sigla; em texto livre vai a sigla. */
function stateOf(estado: string, f: FormField): string {
  const uf = findUf(estado);
  if (!uf) return estado;
  if (!f.options?.length) return uf.sigla;
  return f.options.some((o) => normalize(o) === normalize(uf.sigla)) ? uf.sigla : uf.nome;
}

/** Perguntas para escrever, não dados para copiar: vão sempre para a IA, mesmo que o texto cite "city", "phone" etc. */
const OPEN_RE =
  /\b(why|how|describe|explain|share|tell (us|me)|proud|por ?que|porque|como|conte|descreva|explique|fale|comente|compartilhe|cuent[ae](nos|me)?|describ[ae]|expli(ca|que))\b|^(what|which|qual|quais|que|cual|cuales)\b.*\b(project|experience|challenge|motivat\w*|strength\w*|weakness\w*|projeto|experiencia|desafio|motiva\w*|forte|fraco|proyecto)\b/;

const yesNo = (v: unknown) => (typeof v === "boolean" ? (v ? "Sim" : "Não") : null);

const words = (label: string) => label.split(" ").filter(Boolean).length;

/** Campo de texto livre em que a resposta precisa ser escrita, e não copiada do perfil. */
export function isOpenQuestion(f: Pick<FormField, "label" | "type" | "options">): boolean {
  if (f.options?.length || !["text", "textarea"].includes(f.type)) return false;
  const label = normalize(f.label);
  return OPEN_RE.test(label) || words(label) > 8;
}

/** Dados de outra pessoa ou de uma empresa: "Nome da empresa", "Telefone de emergência". */
const THIRD_PARTY = /\b(empresa|company|employer|empregador|mae|pai|mother|father|madre|padre|emergencia|emergency|referencia|reference|gestor|manager|supervisor|recrutador|recruiter|faculdade|universidade|university|universidad|instituicao|institution|escola|school|curso|course|indicou|referred|conjuge|spouse)\b/;

/** Regras em pt/en/es, sempre com palavras inteiras. A ordem importa: mais específicas primeiro.
 *  max: tamanho máximo do rótulo em palavras. own: só vale quando o dado é do próprio candidato. */
const BASE_RULES: Rule[] = [
  { re: /first name|primeiro nome|^nome$|^name$|^nombre$/, own: true, value: (c) => splitName(p(c).pessoal.nome_completo).first },
  { re: /last name|sobrenome|surname|apellidos?/, own: true, value: (c) => splitName(p(c).pessoal.nome_completo).last },
  { re: /nome social/, value: () => null },
  { re: /nome completo|full name|nombre completo|^nome|candidate name|your name/, own: true, value: (c) => p(c).pessoal.nome_completo },
  { re: /e ?mail|correo/, own: true, value: (c) => p(c).contato.email },
  { re: /whats ?app|whats/, own: true, value: (c) => p(c).contato.whatsapp ?? p(c).contato.telefone },
  { re: /ddd/, own: true, value: (c) => digits(p(c).contato.telefone).slice(2, 4) },
  { re: /celular|telefones?|phone|^mobile|mobile (phone|number)|telefono|fone/, own: true, value: (c, f) => (f.type === "tel" || /numero|number/.test(normalize(f.label)) ? digits(p(c).contato.telefone).slice(2) : p(c).contato.telefone) },
  { re: /cpf/, own: true, max: 20, value: (c) => p(c).pessoal.cpf },
  { re: /estado civil|marital( status)?/, value: (c) => p(c).pessoal.estado_civil },
  { re: /genero|gender|sexo/, max: 20, value: (c) => p(c).pessoal.genero },
  { re: /rg|documento de identidade|^identidade$/, own: true, max: 20, value: (c) => p(c).pessoal.rg },
  { re: /nascimento|birth|birthday|fecha de nacimiento|data de nasc/, own: true, value: (c, f) => (f.type === "date" ? p(c).pessoal.data_nascimento : brDate(p(c).pessoal.data_nascimento)) },
  { re: /cep|zip|zip ?code|postal( code)?/, own: true, value: (c) => p(c).endereco.cep },
  { re: /^(numero|number|n)$|numero (da casa|da residencia|do endereco|residencial)|house number/, value: (c) => p(c).endereco.numero },
  { re: /complemento/, value: (c) => p(c).endereco.complemento ?? "" },
  { re: /bairro|neighborhood|barrio/, own: true, value: (c) => p(c).endereco.bairro },
  { re: /endereco|address|logradouro|rua|direccion|street/, own: true, value: (c) => `${p(c).endereco.logradouro}, ${p(c).endereco.numero}` },
  { re: /cidade|city|ciudad|municipio/, own: true, value: (c) => p(c).endereco.cidade },
  { re: /estado|state|uf|provincia/, own: true, value: (c, f) => stateOf(p(c).endereco.estado, f) },
  { re: /pais|country/, own: true, value: (c) => p(c).endereco.pais },
  { re: /nacionalidade|nationality|nacionalidad/, value: (c) => p(c).pessoal.nacionalidade },
  { re: /linkedin/, own: true, max: 12, value: (c) => p(c).contato.linkedin },
  { re: /github|portfolio|portifolio|site pessoal|website/, own: true, max: 12, value: (c) => p(c).contato.github },
  { re: /pretensao|pretensoes|salario|salary|salarial|expected compensation|remuneracao|remuneracion|compensation/, max: 20, value: (c, f) => (c.salaryAsk ? (f.type === "number" ? digits(c.salaryAsk) : c.salaryAsk) : null) },
  { re: /raca|cor|etnia|race|ethnicity|raza/, max: 20, value: (c) => p(c).pessoal.raca_cor },
  { re: /pcd|deficiencia|disability|discapacidad/, max: 30, value: (c) => (p(c).pessoal.pcd ? "Sim" : "Não") },
  { re: /cnh|habilitacao|driver s? ?licen[sc]e|licencia de conducir|carteira de motorista/, max: 20, value: (c) => (p(c).pessoal.cnh ? `Sim, categoria ${p(c).pessoal.cnh}` : "Não") },
  { re: /ingles|english/, max: 12, value: (c) => level(c, "ingl") },
  { re: /espanhol|spanish|espanol/, max: 12, value: (c) => level(c, "espanh") },
  { re: /viagens|viagem|viajar|travel/, max: 20, value: (c) => yesNo(p(c).disponibilidade.viagens) },
  { re: /mudanca|mudar de cidade|relocat(e|ion)|reubicac(ion|arse)/, max: 20, value: (c) => yesNo(p(c).disponibilidade.mudanca_de_cidade) },
  { re: /inicio|start date|when can you start|incorporacion/, max: 12, value: (c, f) => (f.type === "date" ? null : String(p(c).disponibilidade.inicio ?? "Imediato")) },
  { re: /carta de apresentacao|cover letter|carta de presentacion/, max: 40, value: (c) => c.coverLetter },
];

/** "race" não pode casar com "embrace", nem "address" com "addressed". */
function whole(re: RegExp): RegExp {
  return new RegExp(`\\b(?:${re.source})\\b`);
}
const RULES = BASE_RULES.map((r) => ({ ...r, re: whole(r.re) }));

/** Converte rótulo + tipo + opções numa chave estável para cache de respostas. */
export function fieldKey(f: Pick<FormField, "label" | "type" | "options" | "group">): string {
  const group = f.group ? `${normalize(f.group).slice(0, 80)}>` : "";
  return `${group}${normalize(f.label).slice(0, 80)}|${f.type}|${(f.options ?? []).map(normalize).join(",").slice(0, 120)}`;
}

/** Escolhe a opção mais parecida com o valor (match por texto normalizado). */
export function pickOption(value: string, options: string[]): string | null {
  const v = normalize(value);
  if (!v) return null;
  const opts = options.map((o) => ({ o, n: normalize(o) })).filter((x) => x.n && !/^(selecione|select|seleccione|escolha|choose)/.test(x.n));
  const exact = opts.find((x) => x.n === v);
  if (exact) return exact.o;
  const contains = opts.find((x) => x.n.includes(v) || v.includes(x.n));
  if (contains) return contains.o;
  const yes = /^(sim|yes|si)\b/.test(v);
  const no = /^(nao|no)\b/.test(v);
  if (yes) return opts.find((x) => /^(sim|yes|si)\b/.test(x.n))?.o ?? null;
  if (no) return opts.find((x) => /^(nao|no)\b/.test(x.n))?.o ?? null;
  const firstWord = v.split(" ")[0];
  return opts.find((x) => x.n.split(" ").includes(firstWord))?.o ?? null;
}

/** Responde um campo pelas regras locais (sem IA). null = não sei (vai para a IA ou fica para o usuário). */
export function mapField(f: FormField, c: MapContext): string | null {
  if (f.type === "file") return null;
  const label = normalize(f.label);
  if (!label) return null;
  const letter = /\b(carta de apresentacao|cover letter|carta de presentacion)\b/.test(label);
  if (isOpenQuestion(f) && !letter && OPEN_RE.test(label)) return null;
  const n = words(label);
  const third = THIRD_PARTY.test(label);
  for (const r of RULES) {
    if (!r.re.test(label) || n > (r.max ?? 8) || (r.own && third)) continue;
    const v = r.value(c, f);
    if (v == null) return null;
    if (f.options?.length) return pickOption(v, f.options);
    return v;
  }
  return null;
}
