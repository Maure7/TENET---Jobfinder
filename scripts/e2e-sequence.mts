/**
 * Teste de ponta a ponta do envio em sequência: Chrome de verdade com a extensão, servidor isolado
 * (porta 3779, banco temporário, sem IA) e sites de vaga falsos. Não toca nas vagas reais.
 * Uso: npm run build && npx tsx scripts/e2e-sequence.mts
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, type Page } from "playwright-core";

const PORT = 3779;
const SITE = 3780;
const root = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tenet-e2e-"));
const data = path.join(tmp, "data");
const extDir = path.join(tmp, "ext");
fs.mkdirSync(data);
fs.copyFileSync(path.join(root, "perfil.example.json"), path.join(data, "perfil.json"));
fs.cpSync(path.join(root, "extension"), extDir, { recursive: true });
for (const f of ["background.js", "content.js", "popup.js"]) {
  const p = path.join(extDir, f);
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replaceAll("3777", String(PORT)));
}
process.env.TENET_DATA = data;
const { upsertJob, updateJob, setStatus, getJob } = await import("../lib/db/repo");
const add = (title: string, url: string, score: number) => {
  const id = upsertJob({ source: "gupy", url, title, company: "Empresa Falsa", description: "x" }).id;
  updateJob(id, { score, area: "TI", resumeJson: JSON.stringify({ coverLetter: "Olá" }) });
  setStatus(id, "pronta");
  return id;
};
const site = `http://127.0.0.1:${SITE}`;
const ids = {
  form: add("Vaga formulário", `${site}/form`, 90),
  dead: add("Vaga encerrada", `${site}/dead`, 80),
  linkedin: add("Vaga LinkedIn", "https://www.linkedin.com/jobs/view/1", 70),
  skip: add("Vaga pular", `${site}/old`, 60),
  last: add("Vaga site externo", `${site}/external`, 50),
};

let posts = 0;
const pages: Record<string, string> = {
  "/form": `<form method=post action=/ok><label for=n>Nome completo</label><input id=n name=n><button>Enviar candidatura</button></form>`,
  "/dead": `<h1>Vaga encerrada</h1>`,
  "/old": `<p>Quando sua candidatura for enviada você recebe um e-mail. Candidatura enviada é final.</p><form method=post action=/ok><label for=n>Nome completo</label><input id=n><button>Enviar candidatura</button></form>`,
  "/external": `<a id=go target=_blank rel=noopener href="${site}/company">Candidatar no site da empresa</a>`,
  "/company": `<form method=post action=/ok><label for=n>Nome completo</label><input id=n name=n><button>Enviar candidatura</button></form>`,
};
const server = http.createServer((req, res) => {
  res.setHeader("content-type", "text/html; charset=utf-8");
  if (req.method === "POST") {
    posts++;
    return res.end("<h1>Sua candidatura foi enviada com sucesso</h1>");
  }
  res.end(`<!doctype html><title>Vaga</title>${pages[req.url ?? ""] ?? ""}`);
}).listen(SITE, "127.0.0.1");

const app = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
  env: { ...process.env, TENET_NO_SCHEDULER: "1", TENET_CLAUDE_BIN: "/bin/false" }, stdio: "ignore", detached: true,
});
const until = async (what: string, f: () => unknown, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await Promise.resolve().then(f).catch(() => false)) return console.log("OK   ", what);
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`FALHA ${what}`);
};
const status = (id: number) => getJob(id)!.status;

let ctx: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
try {
  await until("servidor isolado no ar", async () => (await fetch(`http://127.0.0.1:${PORT}/api/status`, { headers: { "X-Tenet": "1" } })).ok);
  ctx = await chromium.launchPersistentContext(path.join(tmp, "chrome"), {
    executablePath: process.env.TENET_CHROME ?? "/usr/bin/google-chrome-stable",
    headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  const c = ctx;
  // Nada sai para o LinkedIn de verdade.
  await c.route("**linkedin.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<label>Nome completo<input id=n></label><button>Candidatura simplificada</button>" }));
  const cdp = await c.browser()!.newBrowserCDPSession();
  await cdp.send("Extensions.loadUnpacked" as never, { path: extDir } as never);
  const panel = await c.newPage();
  const errors: string[] = [];
  panel.on("pageerror", (e) => errors.push(String(e)));
  await panel.goto(`http://localhost:${PORT}/fila`);
  await panel.waitForSelector("html[data-tenet-ext]");
  await panel.getByRole("button", { name: "Enviar em sequência" }).click();
  const tab = async (part: string) => {
    let p: Page | undefined;
    await until(`abriu ${part}`, () => (p = c.pages().find((x) => x.url().includes(part))), 20000);
    return p!;
  };

  const form = await tab("/form");
  await until("preencheu o nome", async () => (await form.inputValue("#n")).length > 3);
  if (posts !== 0 || status(ids.form) !== "aberta") throw new Error("FALHA enviou sozinho");
  console.log("OK    não enviou sozinho");
  await new Promise((r) => setTimeout(r, 5000));
  if (c.pages().some((p) => p.url().includes("/dead"))) throw new Error("FALHA abriu a próxima antes do envio");
  console.log("OK    esperou o envio");
  await form.click("button:has-text('Enviar candidatura')");
  await until("registrou a candidatura", () => status(ids.form) === "aplicada");

  await tab("/dead");
  await until("vaga encerrada saiu da fila", () => status(ids.dead) === "arquivada", 20000);

  const li = await tab(`/candidatura/${ids.linkedin}`);
  await li.waitForSelector("text=Respostas para copiar");
  const [liTab] = await Promise.all([c.waitForEvent("page"), li.getByRole("link", { name: "Abrir a vaga" }).click()]);
  await liTab.waitForLoadState();
  await new Promise((r) => setTimeout(r, 7000));
  if ((await liTab.inputValue("#n")) !== "" || (await liTab.locator("#tenet-card").count())) throw new Error("FALHA a extensão agiu no LinkedIn");
  console.log("OK    não agiu no LinkedIn");
  await li.getByRole("button", { name: "Enviei, próxima" }).click();
  await until("LinkedIn registrado pelo painel", () => status(ids.linkedin) === "aplicada");

  const old = await tab("/old");
  await until("preencheu a vaga com texto enganoso", async () => (await old.inputValue("#n")).length > 3);
  if (status(ids.skip) !== "aberta") throw new Error("FALHA texto do anúncio contou como envio");
  console.log("OK    texto do anúncio não conta como envio");
  await old.click("#tenet-card button:has-text('Pular')");
  await until("pulada voltou para a fila", () => status(ids.skip) === "pronta");

  const ext = await tab("/external");
  await until("aviso da vaga", () => ext.locator("#tenet-card").count());
  const [company] = await Promise.all([c.waitForEvent("page"), ext.click("#go")]);
  await until("aba da empresa ligada à vaga", () => company.locator("#tenet-card button:has-text('Preencher esta página')").count(), 20000);
  if (await company.inputValue("#n")) throw new Error("FALHA preencheu a aba da empresa sem pedir");
  await company.click("#tenet-card button:has-text('Preencher esta página')");
  await until("preencheu quando pedido", async () => (await company.inputValue("#n")).length > 3);
  await company.click("form button");
  await until("registrou a última", () => status(ids.last) === "aplicada", 20000);
  await until("painel mostra o fim", () => panel.locator("text=Terminou: 3 enviadas, 1 puladas, 1 encerradas").count());
  await panel.screenshot({ path: path.join(process.env.E2E_SHOTS ?? tmp, "fila.png") });
  await li.screenshot({ path: path.join(process.env.E2E_SHOTS ?? tmp, "candidatura.png"), fullPage: true });
  if (errors.length) throw new Error("FALHA erros no painel: " + errors.join(" | "));
  console.log("== tudo certo");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  console.error("abas:", ctx?.pages().map((p) => p.url()));
  process.exitCode = 1;
} finally {
  await ctx?.close().catch(() => {});
  try {
    process.kill(-app.pid!);
  } catch {}
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit();
