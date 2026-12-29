import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { dataPath } from "./paths";

const Experience = z.object({
  cargo: z.string(),
  empresa: z.string(),
  inicio: z.string(),
  fim: z.string().nullable().optional(),
  area: z.enum(["TI", "Escritório", "Escritorio"]),
  atividades: z.array(z.string()),
});

const Project = z.object({
  nome: z.string(),
  contexto: z.string(),
  url: z.string().optional(),
  descricao: z.string(),
  destaques: z.array(z.string()),
  tipo: z.string().optional(),
  diferencial_para: z.array(z.string()).optional(),
});

/** Grupo de cidades. "Cidade|País" quando não é no Brasil. */
const Place = z.object({ nome: z.string(), cidades: z.array(z.string()) });

export const ProfileSchema = z
  .object({
    pessoal: z
      .object({
        nome_completo: z.string(),
        data_nascimento: z.string().nullable(),
        cpf: z.string().nullable(),
        rg: z.string().nullable(),
        rg_orgao_emissor: z.string().nullable().optional(),
        estado_civil: z.string().nullable(),
        nacionalidade: z.string(),
        genero: z.string(),
        raca_cor: z.string(),
        pcd: z.boolean(),
        cnh: z.string().nullable(),
      })
      .passthrough(),
    contato: z
      .object({
        email: z.string(),
        telefone: z.string(),
        whatsapp: z.string().optional(),
        linkedin: z.string(),
        github: z.string(),
      })
      .passthrough(),
    endereco: z
      .object({
        logradouro: z.string().nullable(),
        numero: z.string().nullable(),
        complemento: z.string().nullable(),
        bairro: z.string().nullable(),
        cidade: z.string(),
        estado: z.string(),
        cep: z.string().nullable(),
        pais: z.string(),
      })
      .passthrough(),
    disponibilidade: z.record(z.string(), z.unknown()),
    pretensao_salarial: z.record(z.string(), z.unknown()),
    idiomas: z.array(z.object({ idioma: z.string(), nivel: z.string() })),
    formacao: z.array(z.record(z.string(), z.unknown())),
    experiencias: z.array(Experience),
    projetos: z.array(Project),
    habilidades: z.record(z.string(), z.array(z.string())),
    cursos_certificados: z.array(z.record(z.string(), z.unknown())),
    curriculos_base: z.record(z.string(), z.object({ arquivo: z.string(), titulo: z.string(), foto: z.boolean() })),
    regras_curriculo: z.record(z.string(), z.unknown()),
    apresentacao: z
      .object({
        modelo: z.string().optional(),
        /** O que citar em cada tipo de vaga: { suporte, escritorio, desenvolvimento }. */
        focos: z.record(z.string(), z.string()).optional(),
      })
      .passthrough()
      .optional(),
    busca: z
      .object({
        casa: Place.optional(),
        regiao: Place.optional(),
        paises_presencial: z.array(z.string()).optional(),
        linkedin: z.array(z.string()).optional(),
        foto_em: z.array(z.enum(["casa", "regiao"])).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type Profile = z.infer<typeof ProfileSchema>;

export function profilePath(): string {
  return dataPath("perfil.json");
}

const examplePath = () => path.join(process.cwd(), "perfil.example.json");

/** Perfil do usuário. Na primeira vez, começa como cópia do exemplo fictício. */
export function loadProfile(): Profile {
  if (!fs.existsSync(profilePath())) fs.copyFileSync(examplePath(), profilePath());
  return ProfileSchema.parse(JSON.parse(fs.readFileSync(profilePath(), "utf8")));
}

/** O perfil ainda é o de exemplo? Enquanto for, o TENET não busca vagas nem escreve currículos. */
export function isExampleProfile(p = loadProfile()): boolean {
  if (!fs.existsSync(examplePath())) return false;
  const example = JSON.parse(fs.readFileSync(examplePath(), "utf8"));
  return p.pessoal.nome_completo === example.pessoal.nome_completo || p.contato.email === example.contato.email;
}

export function saveProfile(p: unknown): Profile {
  const parsed = ProfileSchema.parse(p);
  fs.writeFileSync(profilePath(), JSON.stringify(parsed, null, 2), { mode: 0o600 });
  return parsed;
}

/** Ids estáveis para experiências e projetos (usados pela IA para não inventar nada). */
export function experienceId(i: number): string {
  return `exp${i + 1}`;
}
export function projectId(i: number): string {
  return `proj${i + 1}`;
}

/** Versão do perfil sem documentos, para mandar à IA. */
export function profileForAi(p: Profile) {
  return {
    nome: p.pessoal.nome_completo,
    cidade: `${p.endereco.cidade}/${p.endereco.estado}`,
    cnh: p.pessoal.cnh,
    idiomas: p.idiomas,
    formacao: p.formacao,
    experiencias: p.experiencias.map((e, i) => ({ id: experienceId(i), ...e })),
    projetos: p.projetos.map((pr, i) => ({ id: projectId(i), ...pr })),
    habilidades: p.habilidades,
    cursos: p.cursos_certificados,
    disponibilidade: p.disponibilidade,
    contato: { linkedin: p.contato.linkedin, github: p.contato.github },
  };
}
