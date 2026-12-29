import type { Lang } from "../db/repo";
import type { ResumeDoc } from "../ai/tasks";
import { experienceId, projectId, type Profile } from "../profile";

export interface ResumeModel {
  lang: Lang;
  name: string;
  headline: string;
  contactLine: string;
  linksLine: string;
  photo: boolean;
  summary: string;
  skills: { group: string; items: string[] }[];
  experiences: { title: string; company: string; period: string; bullets: string[] }[];
  projects: { name: string; context: string; url?: string; description: string; bullets: string[] }[];
  education: string[];
  courses: string[];
  languages: string;
  labels: Record<"summary" | "skills" | "experience" | "projects" | "education" | "courses" | "languages", string>;
}

const LABELS: Record<Lang, ResumeModel["labels"]> = {
  pt: { summary: "Resumo", skills: "Competências", experience: "Experiência profissional", projects: "Projetos", education: "Formação", courses: "Cursos e certificados", languages: "Idiomas" },
  en: { summary: "Summary", skills: "Skills", experience: "Experience", projects: "Projects", education: "Education", courses: "Courses and certificates", languages: "Languages" },
  es: { summary: "Resumen", skills: "Competencias", experience: "Experiencia profesional", projects: "Proyectos", education: "Formación", courses: "Cursos y certificados", languages: "Idiomas" },
};

const MONTHS: Record<Lang, string[]> = {
  pt: ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  es: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
};
const PRESENT: Record<Lang, string> = { pt: "atual", en: "present", es: "actual" };

function ym(s: string | null | undefined, lang: Lang): string {
  if (!s) return PRESENT[lang];
  const [y, m] = s.split("-");
  return m ? `${MONTHS[lang][Number(m) - 1]} ${y}` : y;
}

type Row = Record<string, unknown>;
/** Tradução escrita no perfil: { "traducoes": { "en": "...", "es": "..." } }. */
const translated = (r: Row, lang: Lang) => (r.traducoes as Partial<Record<Lang, string>> | undefined)?.[lang];

const EXPECTED: Record<Lang, string> = { pt: "conclusão prevista:", en: "expected graduation:", es: "egreso previsto:" };
function educationLine(f: Row, lang: Lang): string {
  const own = translated(f, lang);
  if (own) return own;
  const end = f.conclusao_prevista ? `${EXPECTED[lang]} ${f.conclusao_prevista}` : lang === "pt" ? f.status : null;
  return [f.curso, f.instituicao, end].filter(Boolean).join(" | ");
}

const LEVEL: Record<string, Record<Lang, string>> = {
  nativo: { pt: "nativo", en: "native", es: "nativo" },
  "avançado": { pt: "avançado", en: "advanced", es: "avanzado" },
  "intermediário": { pt: "intermediário", en: "intermediate", es: "intermedio" },
  "básico": { pt: "básico", en: "basic", es: "básico" },
};
const LANG_NAMES: Record<string, Record<Lang, string>> = {
  "português": { pt: "Português", en: "Portuguese", es: "Portugués" },
  espanhol: { pt: "Espanhol", en: "Spanish", es: "Español" },
  "inglês": { pt: "Inglês", en: "English", es: "Inglés" },
};

const COUNTRY: Record<Lang, string> = { pt: "", en: ", Brazil", es: ", Brasil" };

/** Monta o modelo final do currículo. Tudo que vem da IA é conferido contra o perfil (ids inexistentes são descartados). */
export function buildResumeModel(doc: ResumeDoc, profile: Profile, lang: Lang, photo: boolean): ResumeModel {
  const expById = new Map(profile.experiencias.map((e, i) => [experienceId(i), e]));
  const projById = new Map(profile.projetos.map((p, i) => [projectId(i), p]));

  const seen = new Set<string>();
  const experiences = doc.experiences
    .filter((e) => expById.has(e.id) && !seen.has(e.id) && seen.add(e.id))
    .map((e) => {
      const src = expById.get(e.id)!;
      return {
        title: e.title || src.cargo,
        company: src.empresa,
        period: `${ym(src.inicio, lang)} – ${ym(src.fim, lang)}`,
        bullets: e.bullets.length ? e.bullets.slice(0, 5) : src.atividades,
      };
    });
  // Experiência que a IA esqueceu entra com o texto original (nunca some do currículo).
  profile.experiencias.forEach((src, i) => {
    if (!seen.has(experienceId(i)))
      experiences.push({ title: src.cargo, company: src.empresa, period: `${ym(src.inicio, lang)} – ${ym(src.fim, lang)}`, bullets: src.atividades });
  });

  const projects = doc.projects
    .filter((p) => projById.has(p.id))
    .slice(0, 3)
    .map((p) => {
      const src = projById.get(p.id)!;
      return { name: src.nome, context: src.contexto, url: src.url, description: "", bullets: p.bullets.slice(0, 4) };
    });

  const loc = `${profile.endereco.cidade}, ${profile.endereco.estado}${COUNTRY[lang]}`;
  const languages = profile.idiomas
    .map((l) => {
      const name = LANG_NAMES[l.idioma.toLowerCase()]?.[lang] ?? l.idioma;
      const level = LEVEL[l.nivel.toLowerCase()]?.[lang] ?? l.nivel;
      return `${name}: ${level}`;
    })
    .join(" · ");

  const courses = profile.cursos_certificados.map((c) => {
    const nome = String(c.nome);
    const name = translated(c, lang) ?? (lang === "en" ? nome.replace(/\bcertificado\b/gi, "certificate") : nome);
    const hours = c.carga_horaria ? String(c.carga_horaria).replace("cada", { pt: "cada", en: "each", es: "c/u" }[lang]) : null;
    const parts = [name, c.instituicao, hours, c.ano].filter(Boolean);
    return parts.join(" | ");
  });

  return {
    lang,
    name: profile.pessoal.nome_completo,
    headline: doc.headline,
    contactLine: [loc, profile.contato.telefone, profile.contato.email].join(" · "),
    linksLine: [profile.contato.github, profile.contato.linkedin].map((u) => u.replace(/^https?:\/\//, "")).join(" · "),
    photo,
    summary: doc.summary,
    skills: doc.skills.filter((s) => s.items.length).slice(0, 6),
    experiences,
    projects,
    education: profile.formacao.map((f) => educationLine(f, lang)),
    courses,
    languages,
    labels: LABELS[lang],
  };
}
