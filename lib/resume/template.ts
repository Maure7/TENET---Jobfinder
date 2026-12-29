import type { ResumeModel } from "./build";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML A4 no mesmo estilo dos currículos base do usuário (títulos azuis com régua). */
export function renderResumeHtml(m: ResumeModel, photoDataUrl?: string): string {
  const photo = m.photo && photoDataUrl ? `<img class="photo" src="${photoDataUrl}" alt="">` : "";
  const section = (title: string, body: string) => (body ? `<section><h2>${esc(title)}</h2>${body}</section>` : "");
  const ul = (items: string[]) => (items.length ? `<ul>${items.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : "");

  return `<!DOCTYPE html>
<html lang="${m.lang}">
<head>
<meta charset="utf-8">
<title>${esc(m.name)}</title>
<style>
  @page { size: A4; margin: 11mm 13mm; }
  * { box-sizing: border-box; }
  body { font-family: Carlito, Calibri, "Liberation Sans", Arial, sans-serif; font-size: 10pt; color: #1a1a1a; line-height: 1.27; margin: 0; }
  header { display: flex; align-items: center; gap: 14px; ${m.photo ? "" : "text-align: center; justify-content: center;"} margin-bottom: 8px; }
  header .who { flex: 1; }
  h1 { font-size: 20pt; margin: 0 0 2px; color: ${m.photo ? "#1f3b66" : "#111"}; }
  .headline { color: #2f5a94; font-weight: bold; font-size: 11pt; margin-bottom: 3px; }
  .contact { font-size: 9.5pt; color: #333; }
  .photo { width: 92px; height: 92px; object-fit: cover; border-radius: 4px; }
  h2 { font-size: 10.5pt; text-transform: uppercase; color: #1f3b66; border-bottom: 1.4px solid #2f5a94; padding-bottom: 1px; margin: 9px 0 4px; letter-spacing: .3px; }
  p { margin: 0 0 4px; }
  ul { margin: 2px 0 5px; padding-left: 16px; }
  li { margin-bottom: 1px; }
  .item-head { margin-top: 5px; }
  .item-head b { font-weight: bold; }
  .muted { color: #444; }
  .skills p { margin-bottom: 2px; }
  section { break-inside: auto; }
  .item-head + ul, h2 { break-after: avoid; }
</style>
</head>
<body>
<header>
  <div class="who">
    <h1>${esc(m.name)}</h1>
    <div class="headline">${esc(m.headline)}</div>
    <div class="contact">${esc(m.contactLine)}</div>
    <div class="contact">${esc(m.linksLine)}</div>
  </div>
  ${photo}
</header>
${section(m.labels.summary, `<p>${esc(m.summary)}</p>`)}
${section(m.labels.skills, `<div class="skills">${m.skills.map((s) => `<p><b>${esc(s.group)}:</b> ${esc(s.items.join(", "))}</p>`).join("")}</div>`)}
${section(
  m.labels.experience,
  m.experiences.map((e) => `<div class="item-head"><b>${esc(e.title)}</b> <span class="muted">| ${esc(e.company)} | ${esc(e.period)}</span></div>${ul(e.bullets)}`).join(""),
)}
${section(
  m.labels.projects,
  m.projects
    .map((p) => `<div class="item-head"><b>${esc(p.name)}</b> <span class="muted">| ${esc(p.context)}${p.url ? ` | ${esc(p.url.replace(/^https?:\/\//, ""))}` : ""}</span></div>${ul(p.bullets)}`)
    .join(""),
)}
${section(m.labels.education, m.education.map((e) => `<p>${esc(e)}</p>`).join(""))}
${section(m.labels.courses, ul(m.courses))}
${section(m.labels.languages, `<p>${esc(m.languages)}</p>`)}
</body>
</html>`;
}
