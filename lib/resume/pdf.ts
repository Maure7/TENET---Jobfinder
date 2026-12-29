import fs from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { dataPath } from "../paths";
import { loadProfile } from "../profile";

const g = globalThis as unknown as { __tenetBrowser?: Promise<Browser> };

function browser(): Promise<Browser> {
  if (!g.__tenetBrowser) {
    g.__tenetBrowser = chromium
      .launch({ executablePath: process.env.TENET_CHROME ?? "/usr/bin/google-chrome-stable", headless: true })
      .catch((e) => {
        g.__tenetBrowser = undefined;
        throw e;
      });
  }
  return g.__tenetBrowser;
}

/** Renderiza HTML em PDF A4 com o Chrome do sistema (sem download de navegador). */
export async function renderPdf(html: string, outPath: string): Promise<string> {
  const b = await browser();
  const page = await b.newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.pdf({ path: outPath, format: "A4", printBackground: true, preferCSSPageSize: true });
  } finally {
    await page.close();
  }
  return outPath;
}

/**
 * Abre uma página pública no Chrome (sem login, perfil vazio) e devolve o que está escrito nela.
 * Para sites montados por JavaScript ou com certificado incompleto, que o fetch do Node não lê.
 */
/** Print de uma página HTML, na altura do conteúdo. */
export async function renderPng(html: string, width = 860): Promise<Buffer> {
  const page = await (await browser()).newPage({ viewport: { width, height: 300 }, deviceScaleFactor: 2 });
  try {
    await page.setContent(html, { waitUntil: "load" });
    return await page.screenshot({ fullPage: true });
  } finally {
    await page.close();
  }
}

export interface PageLink {
  text: string;
  href: string;
  /** Título do cartão onde o link está, quando o link em si só diz "Ver vaga". */
  near?: string;
}
export async function renderPage(url: string, waitFor?: string, timeoutMs = 20000, click?: string): Promise<{ url: string; html: string; text: string; links: PageLink[] }> {
  if (!/^https?:\/\//i.test(url)) throw new Error("endereço inválido");
  const ctx = await (await browser()).newContext();
  try {
    const page = await ctx.newPage();
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    if (res && res.status() >= 400) throw new Error(`${new URL(url).host} respondeu ${res.status()}`);
    if (waitFor) await page.waitForSelector(waitFor, { timeout: timeoutMs }).catch(() => {});
    else await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    if (click) {
      await page.getByText(click, { exact: true }).first().click({ timeout: 5000 });
      await page.waitForTimeout(1500);
    }
    const got = await page.evaluate(() => ({
      text: (document.querySelector("main") ?? document.body).innerText,
      links: [...document.querySelectorAll("a[href]")].map((a) => {
        let box: Element | null = a;
        let heads: Element[] = [];
        for (let i = 0; i < 5 && box && !heads.length; i++, box = box.parentElement) heads = [...box.querySelectorAll("h1,h2,h3,h4,h5,h6")];
        return { text: (a.textContent ?? "").trim(), href: (a as HTMLAnchorElement).href, near: heads.length === 1 ? (heads[0].textContent ?? "").trim() : "" };
      }),
    }));
    // Alguns murais mostram a descrição dentro de um iframe da própria página.
    for (const f of page.frames().slice(1, 6)) {
      const inner = await f.evaluate(() => document.body?.innerText ?? "").catch(() => "");
      if (inner.trim().length > 200) got.text += `\n${inner}`;
    }
    return { url: page.url(), html: await page.content(), ...got };
  } finally {
    await ctx.close();
  }
}

export async function closeBrowser() {
  if (g.__tenetBrowser) (await g.__tenetBrowser).close();
  g.__tenetBrowser = undefined;
}

/** Foto do currículo de Escritório (extraída uma vez com pdfimages) como data URL. */
export function photoDataUrl(): string | undefined {
  const out = dataPath("foto.png");
  if (!fs.existsSync(out)) {
    try {
      const base = loadProfile().curriculos_base["Escritorio"]?.arquivo;
      if (!base) return undefined;
      const src = path.isAbsolute(base) ? base : path.join(process.cwd(), base);
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tenet-foto-"));
      execFileSync("pdfimages", ["-png", "-f", "1", "-l", "1", src, path.join(tmp, "f")]);
      const first = fs.readdirSync(tmp).sort()[0];
      if (!first) return undefined;
      fs.copyFileSync(path.join(tmp, first), out);
    } catch {
      return undefined;
    }
  }
  return `data:image/png;base64,${fs.readFileSync(out).toString("base64")}`;
}
