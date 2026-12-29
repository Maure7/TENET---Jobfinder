/* TENET — service worker: abre abas de vagas, fala com o servidor local (localhost:3777). */
importScripts("queue.js");
const Q = globalThis.TenetQueue;
const SERVER = "http://localhost:3777";

async function api(path, body) {
  const res = await fetch(SERVER + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json", "X-Tenet": "1" } : { "X-Tenet": "1" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

// As mudanças no storage passam por uma fila única: dois avisos ao mesmo tempo não podem se sobrescrever.
let chain = Promise.resolve();
function locked(fn) {
  const run = chain.then(fn);
  chain = run.catch(() => {});
  return run;
}

/**
 * Extensão carregada da pasta não se atualiza sozinha: o painel informa a versão que está no disco e, se for outra, ela se recarrega.
 * Uma vez por versão, e nunca com vagas abertas: recarregar apagaria a sequência.
 */
async function updateSelf() {
  const { extension } = await api("/api/status");
  if (!extension || extension === chrome.runtime.getManifest().version) return false;
  if ((await getSeq()) || Object.keys(await getTabs()).length) return false;
  if ((await chrome.storage.local.get("triedVersion")).triedVersion === extension) return false;
  await chrome.storage.local.set({ triedVersion: extension });
  chrome.runtime.reload();
  return true;
}
// Instalou ou atualizou: o painel aberto precisa recarregar para falar com a versão nova.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: ["http://localhost/*", "http://127.0.0.1/*"] });
  for (const t of tabs) if (new URL(t.url).port === new URL(SERVER).port) chrome.tabs.reload(t.id);
});

/** tabId → { jobId, inherited, seen }. inherited: aba aberta a partir da vaga (ex.: site da empresa). */
async function getTabs() {
  return (await chrome.storage.session.get("tabJobs")).tabJobs || {};
}
function setTab(tabId, value) {
  return locked(async () => {
    const m = await getTabs();
    if (value == null) delete m[tabId];
    else m[tabId] = value;
    await chrome.storage.session.set({ tabJobs: m });
  });
}

async function getSeq() {
  return (await chrome.storage.session.get("seq")).seq || null;
}
/** Aplica fn à fila e grava. Devolve [antes, depois]. */
function changeSeq(fn) {
  return locked(async () => {
    const before = await getSeq();
    const after = fn(before);
    if (after !== before) await chrome.storage.session.set({ seq: after });
    return [before, after];
  });
}

async function openJob(j, active) {
  const tab = await chrome.tabs.create({ url: j.url, active });
  await setTab(tab.id, { jobId: j.id });
  api("/api/ext/opened", { jobId: j.id }).catch(() => {});
}

async function openJobs(jobs) {
  let first = true;
  for (const j of jobs) {
    await openJob(j, first);
    first = false;
    await new Promise((r) => setTimeout(r, 1200));
  }
}

/** Tempo para o usuário ler a confirmação (ou clicar em Pausar) antes da próxima vaga. */
const NEXT_DELAY = 4000;

async function openCurrent() {
  const q = await getSeq();
  const j = Q.current(q);
  if (!j || q.state !== "running") return;
  const tabs = await getTabs();
  const open = Object.keys(tabs).find((t) => tabs[t].jobId === j.id);
  if (open) {
    const ok = await chrome.tabs.update(Number(open), { active: true }).then(() => true, () => false);
    if (ok) return;
    await setTab(open, null);
  }
  await openJob(j, true);
}

/** A vaga atual terminou (enviada, pulada ou encerrada): agenda a próxima. */
async function finish(jobId, outcome) {
  const [before, after] = await changeSeq((q) => (q ? Q.advance(q, jobId, outcome) : q));
  if (after !== before && after.state === "running") {
    const next = Q.current(after).id;
    setTimeout(async () => {
      const q = await getSeq();
      if (Q.current(q)?.id === next) openCurrent(); // openCurrent confere se não foi pausada nesse meio-tempo
    }, outcome === "sent" ? NEXT_DELAY : 600);
  }
  return Q.summary(after);
}

async function fileAsBase64(path) {
  const res = await fetch(SERVER + path, { headers: { "X-Tenet": "1" } });
  if (!res.ok) return null;
  const name = decodeURIComponent((res.headers.get("Content-Disposition") || "").match(/filename\*=UTF-8''([^;]+)/)?.[1] || "arquivo");
  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { name, type: res.headers.get("Content-Type"), base64: btoa(bin) };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    const tabId = sender.tab?.id;
    switch (msg.type) {
      case "panel:hello":
        return { ok: true, updating: await updateSelf() };
      case "panel:open":
        await openJobs(msg.jobs || []);
        return { ok: true };
      case "seq:start": {
        const q = Q.start(msg.jobs);
        await changeSeq(() => q);
        await openCurrent();
        return { ok: true, seq: Q.summary(q) };
      }
      case "seq:get":
        return { ok: true, seq: Q.summary(await getSeq()) };
      case "seq:pause":
        return { ok: true, seq: Q.summary((await changeSeq(Q.pause))[1]) };
      case "seq:resume": {
        const [, q] = await changeSeq(Q.resume);
        await openCurrent();
        return { ok: true, seq: Q.summary(q) };
      }
      case "seq:stop":
        await changeSeq(() => null);
        return { ok: true, seq: null };
      case "skip":
        await api("/api/ext/skipped", { jobId: msg.jobId });
        return { ok: true, seq: await finish(msg.jobId, "skipped") };
      case "whoami": {
        const t = (await getTabs())[tabId];
        if (!t) return { jobId: null };
        if (!t.seen) await setTab(tabId, { ...t, seen: true });
        const info = await api(`/api/ext/job/${t.jobId}`).catch(() => null);
        const seq = Q.summary(await getSeq());
        // first: primeira página da aba. Texto de "candidatura enviada" nela não prova que o usuário enviou agora.
        return { jobId: t.jobId, info, inherited: !!t.inherited, first: !t.seen, seq: seq?.current?.id === t.jobId ? seq : null };
      }
      case "answers":
        return api("/api/ext/answers", { jobId: msg.jobId ?? null, url: msg.url, fields: msg.fields, smart: msg.smart });
      case "learn":
        return api("/api/ext/learn", { field: msg.field, value: msg.value });
      case "pdf":
        return msg.jobId ? fileAsBase64(`/api/jobs/${msg.jobId}/pdf`) : null;
      case "specs":
        return fileAsBase64("/api/ext/specs");
      case "applied":
        if (msg.jobId) await api("/api/ext/applied", { jobId: msg.jobId, url: msg.url });
        return { ok: true, seq: msg.jobId ? await finish(msg.jobId, "sent") : null };
      case "closed":
        if (msg.jobId) await api("/api/ext/closed", { jobId: msg.jobId });
        return { ok: true, seq: msg.jobId ? await finish(msg.jobId, "closed") : null };
      case "attach-tab":
        // Popup: associa a aba atual a uma vaga manualmente.
        await setTab(msg.tabId, msg.jobId == null ? null : { jobId: msg.jobId });
        return { ok: true };
      case "ping":
        return api("/api/status").then((s) => ({ ok: true, status: s })).catch((e) => ({ ok: false, error: String(e) }));
      default:
        return null;
    }
  })()
    .then(sendResponse)
    .catch((e) => sendResponse({ error: String(e) }));
  return true;
});

// Link da vaga que abre em outra aba (ex.: site da empresa) continua ligado à mesma vaga.
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.openerTabId == null) return;
  const parent = (await getTabs())[tab.openerTabId];
  if (parent) await setTab(tab.id, { jobId: parent.jobId, inherited: true });
});

// Fechou a última aba da vaga atual sem enviar: pausa (não conta como envio).
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const jobId = (await getTabs())[tabId]?.jobId;
  await setTab(tabId, null);
  if (!jobId || Object.values(await getTabs()).some((t) => t.jobId === jobId)) return;
  await changeSeq((q) => (Q.current(q)?.id === jobId ? Q.pause(q) : q));
});
