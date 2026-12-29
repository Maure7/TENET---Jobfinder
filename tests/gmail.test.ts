import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildMime } from "../lib/gmail/mime";
import { gmailStatus, saveCredentials } from "../lib/gmail/auth";
import { extractEmails, rootDomain, companyLang } from "../lib/companies";
import { matchesPlace, parsePlace } from "../lib/places";
import { insertEmail, listEmails, readyEmailsCount } from "../lib/gmail/emails";

describe("gmail", () => {
  it("builds MIME with a PDF attachment and UTF-8 subject", () => {
    const pdf = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "m-")), "Currículo.pdf");
    fs.writeFileSync(pdf, "%PDF-1.4 teste");
    const raw = Buffer.from(buildMime({ to: "rh@x.com", subject: "Candidatura: Suporte de TI", body: "Olá, tudo bem?", attachmentPath: pdf }), "base64url").toString();
    expect(raw).toContain("To: rh@x.com");
    expect(raw).toContain("=?UTF-8?B?");
    expect(raw).toContain("multipart/mixed");
    expect(raw).toContain(Buffer.from("%PDF-1.4 teste").toString("base64"));
    expect(raw).toContain("filename*=UTF-8''Curr%C3%ADculo.pdf");
  });

  it("reports status without credentials and validates uploads", () => {
    expect(gmailStatus()).toBe("nao_configurado");
    expect(() => saveCredentials('{"foo":1}')).toThrow();
    saveCredentials(JSON.stringify({ installed: { client_id: "a", client_secret: "b" } }));
    expect(gmailStatus()).toBe("desconectado");
  });

  it("counts ready emails", () => {
    insertEmail({ company_id: null, job_id: null, kind: "intro", lang: "pt", to_addr: "a@b.com", subject: "s", body: "b", pdf_path: null, parent_id: null });
    expect(readyEmailsCount()).toBe(1);
    expect(listEmails()[0].place_country).toBeNull();
  });
});

describe("company contacts", () => {
  it("stays fast on huge unbroken blobs and undoes JSON escapes", () => {
    const html = "A".repeat(500_000) + ' "\\u003erh@empresa.com" ' + "b.".repeat(250_000);
    const t = performance.now();
    expect(extractEmails(html, "empresa.com")).toEqual(["rh@empresa.com"]);
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it("extracts only same-domain emails, HR first, ignoring images", () => {
    const html = `contato@empresa.com.br <a href="mailto:rh@empresa.com.br">RH</a> logo@2x.png foo@gmail.com noreply@empresa.com.br vagas@empresa.com.br`;
    expect(extractEmails(html, "empresa.com.br")).toEqual(["rh@empresa.com.br", "vagas@empresa.com.br", "contato@empresa.com.br"]);
    expect(extractEmails('<input placeholder="abc@empresa.com"> joao.silva@empresa.com rh@empresa.com', "empresa.com")).toEqual(["rh@empresa.com"]);
  });
  it("computes root domain and language", () => {
    expect(rootDomain("www.sicredi.com.br")).toBe("sicredi.com.br");
    expect(rootDomain("careers.google.com")).toBe("google.com");
    expect(companyLang("Uruguay")).toBe("es");
    expect(companyLang("United States")).toBe("en");
    expect(companyLang("Brasil")).toBe("pt");
  });
});

describe("places", () => {
  it("groups region variants of the same city and filters by country or city", () => {
    const rmc = parsePlace("Brasil", "Campinas e região metropolitana");
    expect(rmc).toEqual(parsePlace("Brasil", "Campinas (RMC)"));
    expect(parsePlace("Estados Unidos", "Estados Unidos (remoto global)").city).toBe("");
    expect(matchesPlace(rmc, "Brasil") && matchesPlace(rmc, "Brasil|Campinas") && matchesPlace(rmc, "")).toBe(true);
    expect(matchesPlace(rmc, "Brasil|São Leopoldo") || matchesPlace(rmc, "Uruguai")).toBe(false);
  });
});
