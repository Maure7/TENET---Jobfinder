// @vitest-environment jsdom
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const core = require("../core.js");

function setup(html: string) {
  document.body.innerHTML = html;
  return document;
}

describe("extension core", () => {
  it("extracts labeled fields, radios and selects", () => {
    const doc = setup(`
      <label for="n">Nome completo</label><input id="n" name="nome">
      <div><span>E-mail</span><input type="email" name="email"></div>
      <select name="genero" aria-label="Gênero"><option>Selecione</option><option>Homem cis</option><option>Mulher cis</option></select>
      <fieldset><legend>Você é PcD?</legend><label><input type="radio" name="pcd" value="s">Sim</label><label><input type="radio" name="pcd" value="n">Não</label></fieldset>
      <input type="hidden" name="csrf" value="x">
      <div style="display:none"><input name="escondido"></div>
      <input type="file" name="cv" aria-label="Currículo">
    `);
    const f = core.extractFields(doc);
    expect(f.map((x: { label: string }) => x.label)).toEqual(["Nome completo", "E-mail", "Gênero", "Você é PcD?", "Currículo"]);
    expect(f.find((x: { type: string }) => x.type === "radio").options).toEqual(["Sim", "Não"]);
  });

  it("fills React-like inputs, selects and radios, marks unknown ones", () => {
    const doc = setup(`
      <label for="n">Nome</label><input id="n">
      <label for="g">Gênero</label><select id="g"><option>Selecione</option><option>Mulher cis</option><option>Homem cis</option></select>
      <fieldset><legend>PcD</legend><label><input type="radio" name="pcd">Sim</label><label><input type="radio" name="pcd">Não</label></fieldset>
      <label for="q">Conte um desafio</label><textarea id="q"></textarea>
    `);
    const input = doc.getElementById("n") as HTMLInputElement;
    let reactSaw = "";
    input.addEventListener("input", () => (reactSaw = input.value));
    const fields = core.extractFields(doc);
    const r = core.fillFields(doc, [
      { key: fields[0].key, value: "João" },
      { key: fields[1].key, value: "Homem cis" },
      { key: "radio:pcd", value: "Não" },
    ]);
    expect(reactSaw).toBe("João");
    expect((doc.getElementById("g") as HTMLSelectElement).value).toBe("Homem cis");
    const radios = doc.querySelectorAll<HTMLInputElement>("input[name=pcd]");
    expect(radios[1].checked).toBe(true);
    expect(r.filled).toBe(3);
    expect(r.missing.map((m: { label: string }) => m.label)).toEqual(["Conte um desafio"]);
    expect((doc.getElementById("q") as HTMLElement).style.outline).toContain("dashed");
  });

  it("never overwrites what the user already typed", () => {
    const doc = setup(`<label for="n">Nome</label><input id="n" value="Já digitado">`);
    const f = core.extractFields(doc);
    core.fillFields(doc, [{ key: f[0].key, value: "Outro" }]);
    expect((doc.getElementById("n") as HTMLInputElement).value).toBe("Já digitado");
  });

  it("finds submit buttons and detects success pages", () => {
    const doc = setup(`<button>Próximo</button><button>Enviar candidatura</button><p>texto</p>`);
    expect(core.findSubmitButtons(doc).map((b: HTMLElement) => b.textContent)).toEqual(["Enviar candidatura"]);
    expect(core.looksSubmitted(doc)).toBe(false);
    setup(`<h1>Sua candidatura foi enviada com sucesso!</h1>`);
    expect(core.looksSubmitted(document)).toBe(true);
  });

  it("reads long questions, checkbox groups and hints", () => {
    const long = "Tell us about a project you are proud of, including your role. ".repeat(4).trim();
    const doc = setup(`<div><p>${long}</p><div><input id="p" maxlength="300"></div></div>
      <fieldset><legend>Which languages?</legend><label><input type="checkbox" name="l">Python</label><label><input type="checkbox" name="l">Java</label></fieldset>`);
    const f = core.extractFields(doc);
    expect(f[0]).toMatchObject({ label: long, maxLength: 300 });
    expect(f[1]).toMatchObject({ label: "Python", group: "Which languages?" });
    expect(new Set(f.map((x: { key: string }) => x.key)).size).toBe(3);
  });

  it("reports as missing what the site erased, and keeps what stayed", async () => {
    const doc = setup(`<label for="a">A</label><input id="a"><label for="b">B</label><input id="b">`);
    const b = doc.getElementById("b") as HTMLInputElement;
    b.addEventListener("input", () => (b.value = ""));
    const f = core.extractFields(doc);
    const r = core.fillFields(doc, f.map((x: { key: string }) => ({ key: x.key, value: "texto", open: true })));
    expect(await core.recheck(doc, r.written, async () => {})).toEqual([f[1].key]);
    expect(b.style.outline).toContain("dashed");
    expect(core.readText(doc, f[0].key)).toBe("texto");
  });

  it("tells apart the resume and a screenshot of the computer specs, even behind a Browse button", () => {
    const doc = setup(`
      <div><div><span>Resume *</span></div><div><label for="a">Browse</label><input type="file" id="a"></div></div>
      <div><div><span>Please attach a screenshot of your computer specifications *</span></div><div><label for="b">Browse</label><input type="file" id="b"></div></div>
      <div><div><span>Internet speed test screenshot</span></div><div><input type="file" id="c"></div></div>`);
    const f = core.extractFields(doc);
    expect(f.map((x: { kind: string }) => x.kind)).toEqual(["resume", "specs", "other"]);
    expect(f[1].label).toContain("computer specifications");
    expect(f.map((x: { required: boolean }) => x.required)).toEqual([true, true, false]);
  });

  it("only treats a lone file field as the resume when nothing says otherwise", () => {
    const kind = (html: string) => core.fileKind(setup(html).querySelector("input"));
    expect(kind(`<div>Anexar arquivo<input type="file"></div>`)).toBe("");
    expect(kind(`<div>Print das especificações do seu computador<input type="file"></div>`)).toBe("specs");
    expect(kind(`<div>Carta de apresentação<input type="file"></div>`)).toBe("other");
  });
});
