/* TENET — content script. No painel: ponte painel → extensão. Nas vagas: preenche e destaca o Enviar. */
(function () {
  "use strict";
  const core = globalThis.TenetCore;
  const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r)));
  const isPanel = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === "3777";

  // ---------------------------------------------------------------- painel
  if (isPanel) {
    document.documentElement.dataset.tenetExt = chrome.runtime.getManifest().version;
    // O card usa a mesma cor e o mesmo modo claro ou escuro escolhidos no painel.
    const saveTheme = () => {
      const { mode, accent } = document.documentElement.dataset;
      chrome.storage.local.set({ theme: { mode, accent } });
    };
    saveTheme();
    send({ type: "panel:hello" });
    new MutationObserver(saveTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "data-accent"] });
    window.addEventListener("message", async (ev) => {
      if (ev.source !== window || !ev.data || ev.data.source !== "tenet-panel") return;
      if (ev.data.type === "open") {
        const r = await send({ type: "panel:open", jobs: ev.data.jobs });
        window.postMessage({ source: "tenet-ext", type: "opened", ok: !!(r && r.ok) }, "*");
      } else if (/^(seq:(start|get|pause|resume|stop)|applied|skip)$/.test(ev.data.type)) {
        // Envio em sequência: o painel comanda e recebe o andamento.
        const r = await send({ type: ev.data.type, jobs: ev.data.jobs, jobId: ev.data.jobId });
        window.postMessage({ source: "tenet-ext", type: "seq", ok: !!(r && r.ok), seq: (r && r.seq) || null }, "*");
      }
    });
    window.postMessage({ source: "tenet-ext", type: "ready" }, "*");
    return;
  }

  // ---------------------------------------------------------------- páginas de vagas
  let jobId = null;
  let info = null;
  let busy = false;
  let pdfFile = null;
  let applied = false;
  let autoOpened = false;
  let inherited = false;
  let seq = null; // preenchido só quando esta é a vaga atual do envio em sequência
  let ignoreSuccessText = false;

  let last = { text: "", tone: "ok" }; // recado atual do card
  let review = []; // textos da IA para ler: [{key,label}]
  let missing = []; // sem resposta: [{key,label}]
  const asked = new Set(); // campos já consultados: mudanças na página não perguntam à IA de novo
  const known = new Map(); // key → campo, para aprender com as correções

  function banner(text, tone) {
    last = { text, tone };
    draw();
  }

  function draw() {
    const main = [];
    const more = [];
    if (!applied) {
      main.push({ label: inherited && !asked.size ? "Preencher esta página" : "Preencher de novo", tip: "Preenche os campos que ainda estão vazios", icon: "wand", run: () => fillNow(true), busy });
      if (jobId) main.push({ label: "Já enviei", tip: "Marca esta vaga como enviada no painel", icon: "check", run: () => markApplied("manual") });
      if (seq) more.push({ label: "Pular", tip: "Deixa esta vaga na fila e abre a próxima", run: skip });
    }
    if (seq && seq.state === "running") {
      more.push({ label: "Pausar", tip: "Para de abrir as próximas vagas", run: () => control("seq:pause", "Sequência pausada. Continue pelo painel quando quiser.") });
      more.push({ label: "Encerrar", tip: "Termina o envio em sequência", run: () => control("seq:stop", "Sequência encerrada.") });
    }
    TenetCard.render({
      title: info ? info.title : "TENET",
      subtitle: info ? info.company : "Preenchimento de formulário",
      smart: applied ? [] : [{ label: "Completar inteligente", tip: "A IA lê as perguntas diferentes desta página, responde por você e anexa o que souber. Você confere antes de enviar", icon: "wand", primary: true, run: () => fillNow(true, true) }],
      step: seq ? { pos: seq.pos, total: seq.total } : null,
      text: last.text,
      tone: last.tone,
      busy,
      review: applied ? [] : review.map((f) => ({ ...f, go: () => goTo(f.key), redo: ["text", "textarea"].includes(known.get(f.key)?.type) ? () => rewrite(f) : null })),
      missing: applied ? [] : missing.map((f) => ({ ...f, go: () => goTo(f.key) })),
      main,
      more,
    });
  }

  function goTo(key) {
    const el = core.elementOf(document, key);
    if (!el) return;
    // O campo de arquivo costuma ficar escondido atrás de um botão: rola até o bloco visível.
    let seen = el;
    while (seen.parentElement && !seen.getClientRects().length) seen = seen.parentElement;
    seen.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    el.focus({ preventScroll: true });
  }

  /** Pede à IA outra versão de um texto que ela escreveu. */
  async function rewrite(f) {
    if (busy) return;
    const field = known.get(f.key);
    const current = core.readText(document, f.key);
    if (!field) return;
    busy = true;
    f.working = true;
    banner("Escrevendo outra versão…", "ok");
    try {
      const r = await send({ type: "answers", jobId, url: location.href, fields: [{ ...field, avoid: current || "(vazio)" }] });
      const a = r && r.answers && r.answers[0];
      // Se ele mexeu no texto enquanto a IA escrevia, o dele fica.
      if (a && core.readText(document, f.key) === current) {
        core.replaceText(document, f.key, a.value);
        await core.recheck(document, [{ key: f.key, value: a.value }], wait);
        saved.set(f.key, core.readText(document, f.key));
      }
      last = a ? { text: "Nova versão escrita. Leia antes de enviar.", tone: "done" } : { text: "A IA não respondeu agora. Tente de novo em instantes.", tone: "warn" };
    } finally {
      busy = false;
      f.working = false;
      draw();
    }
  }

  /** Aprende com o que você escreve ou corrige: na próxima vez a IA responde mais parecido com você. */
  document.addEventListener("change", onEdit, true);
  document.addEventListener("focusout", onEdit, true);
  const saved = new Map();
  function onEdit(ev) {
    const el = ev.target;
    const key = el && el.dataset && el.dataset.tenetKey;
    const field = key && known.get(key);
    if (!ev.isTrusted || busy || !field || !["text", "textarea"].includes(field.type)) return;
    const value = core.readText(document, key);
    if (!value) return;
    if (missing.some((m) => m.key === key)) {
      missing = missing.filter((m) => m.key !== key);
      core.markDone(document, key);
      draw();
    }
    if (saved.get(key) === value) return;
    saved.set(key, value);
    send({ type: "learn", field, value });
  }

  async function control(type, text) {
    const r = await send({ type });
    seq = (r && r.seq) || null;
    banner(text, "ok");
  }

  async function skip() {
    const r = await send({ type: "skip", jobId });
    if (!r || !r.ok) return banner("Não consegui pular: o TENET não respondeu. Confira se o painel está ligado.", "warn");
    applied = true; // esta aba não preenche mais nada
    seq = null;
    banner(afterText("Vaga pulada. Ela continua na sua fila.", r.seq), "ok");
  }

  function afterText(text, s) {
    if (!s) return text;
    if (s.state === "done") return `${text} Fim da sequência: ${s.sent} enviadas, ${s.skipped} puladas.`;
    return s.state === "running" ? `${text} Abrindo a próxima…` : text;
  }

  function highlightSubmit() {
    core.findSubmitButtons(document).forEach((b) => {
      b.style.outline = "3px solid #e5484d";
      b.style.outlineOffset = "3px";
      b.title = "TENET: revise e clique aqui para enviar";
    });
  }

  async function loadPdf() {
    if (!pdfFile && jobId) pdfFile = await download({ type: "pdf", jobId });
    return pdfFile;
  }

  async function download(msg) {
    const r = await send(msg);
    if (!r || !r.base64) return null;
    const bin = atob(r.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], r.name, { type: r.type });
  }

  /** Abre o formulário em sites conhecidos (Gupy: Candidatar-se). Isso não envia nada. */
  function openApplyForm() {
    if (autoOpened) return;
    const host = location.hostname;
    let re = null;
    if (/gupy\.io$/.test(host)) re = /^(candidatar-se|quero me candidatar|candidatar)$/i;
    if (!re) return;
    const b = Array.from(document.querySelectorAll("button, a")).find((x) => re.test((x.textContent || "").replace(/\s+/g, " ").trim()));
    if (b) {
      autoOpened = true;
      b.click();
    }
  }

  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  /** smart: botão Completar inteligente. A IA recebe o texto da página, tudo o que ela responde vai para conferência e os anexos pedidos são tratados. */
  async function fillNow(force, smart) {
    if (busy || applied) return;
    const id = (f) => `${f.key}|${f.label}`;
    const fields = core.extractFields(document).filter((f) => !f.filled && (force || !asked.has(id(f))));
    const fillable = fields.filter((f) => f.type !== "file");
    const files = fields.filter((f) => f.type === "file");
    if (!fillable.length && !files.length) {
      if (force) banner("Não achei campos vazios nesta página.", "ok");
      return;
    }
    if (smart) fillable.forEach((f) => {
      const el = core.elementOf(document, f.key);
      if (el) f.context = core.contextFor(el);
    });
    fields.forEach((f) => {
      asked.add(id(f));
      known.set(f.key, f);
    });
    busy = true;
    try {
      banner(smart ? "Lendo a página e pensando nas respostas. Pode levar até um minuto…" : `Lendo ${fillable.length} ${fillable.length === 1 ? "campo" : "campos"} e escrevendo as respostas…`, "ok");
      let filled = 0;
      let problem = "";
      if (fillable.length) {
        const r = await send({ type: "answers", jobId, url: location.href, fields: fillable, smart: smart ? { page: (document.body.innerText || "").slice(0, 4000) } : undefined });
        if (r && r.answers) {
          const result = core.fillFields(document, r.answers);
          const erased = new Set(await core.recheck(document, result.written, wait));
          result.written.forEach((w) => saved.set(w.key, core.readText(document, w.key))); // texto da IA não é texto seu: só aprende se você mudar
          filled = result.filled - erased.size;
          const keys = new Set(fillable.map((f) => f.key));
          const now = result.missing.concat(result.written.filter((w) => erased.has(w.key)));
          missing = missing.filter((m) => !keys.has(m.key) && core.elementOf(document, m.key)).concat(now.map(({ key, label }) => ({ key, label, note: r.notes && r.notes[key] })));
          const open = new Set(r.answers.filter((a) => a.open).map((a) => a.key));
          review = review
            .filter((f) => !keys.has(f.key) && core.elementOf(document, f.key))
            .concat(fillable.filter((f) => open.has(f.key) && !now.some((m) => m.key === f.key)).map(({ key, label }) => ({ key, label })));
          if (r.aiError) problem = "A IA não respondeu agora. Clique em Preencher de novo.";
        } else problem = "O TENET não respondeu. Confira se o painel está ligado.";
      }
      let attached = 0;
      if (files.length) {
        const f = await loadPdf();
        if (f) attached = core.attachFile(document, f);
      }
      const image = smart ? await attachOthers(files) : false;
      highlightSubmit();
      if (problem) return banner(problem, "warn");
      const done = `${filled} ${filled === 1 ? "campo preenchido" : "campos preenchidos"}${attached ? ", currículo anexado" : ""}${image ? ", imagem do computador anexada" : ""}.`;
      banner(`${done} ${missing.length ? "Complete o que falta, revise e envie." : "Revise e clique no botão com borda vermelha."}`, missing.length ? "warn" : "done");
    } finally {
      busy = false;
      draw();
    }
  }

  /** Anexos fora do comum: o print do computador o TENET faz; os outros ele avisa que faltam. */
  async function attachOthers(files) {
    let image = false;
    const keys = new Set(files.map((f) => f.key));
    missing = missing.filter((m) => !keys.has(m.key));
    review = review.filter((m) => !keys.has(m.key));
    for (const f of files) {
      if (f.kind === "resume" || (!f.kind && !f.required)) continue;
      const el = core.elementOf(document, f.key);
      if (!el || el.dataset.tenetSent) continue;
      if (f.kind === "specs") {
        const png = await download({ type: "specs" });
        if (png && core.attachFile(document, png, "specs") && el.dataset.tenetSent) {
          image = true;
          review.push({ key: f.key, label: "Imagem com a configuração deste computador", note: "Anexada. Se a empresa quiser a tela do próprio sistema, troque pelo seu print." });
          continue;
        }
      }
      if (f.required || f.kind) missing.push({ key: f.key, label: f.label, note: "Anexe você: não tenho esse arquivo." });
    }
    return image;
  }

  async function markApplied(how) {
    if (applied) return;
    applied = true;
    const r = await send({ type: "applied", jobId, url: location.href, how });
    if (!r || !r.ok) {
      applied = false;
      ignoreSuccessText = true; // sem isto, o texto de sucesso tentaria registrar sem parar
      return banner("Não consegui registrar: o TENET não respondeu. Ligue o painel e clique em Já enviei.", "warn");
    }
    if (seq) seq = r.seq;
    banner(afterText("Candidatura registrada no painel. Boa sorte!", r.seq), "done");
  }

  let timer = null;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (applied) return;
      if (jobId && !ignoreSuccessText && core.looksSubmitted(document)) return markApplied("auto");
      if (inherited) return; // página aberta a partir da vaga: só preenche se o usuário pedir
      openApplyForm();
      await fillNow(false);
    }, 900);
  }

  const DEAD = /n[aã]o encontramos a p[aá]gina|p[aá]gina n[aã]o encontrada|vaga (foi )?(encerrada|expirada|finalizada)|vaga n[aã]o est[aá] mais dispon[ií]vel|inscri[cç][oõ]es (est[aã]o )?encerradas|page not found|no longer (available|accepting applications)|job (has )?expired/i;
  function isDeadPage() {
    if (/\b404\b/.test(document.title)) return true;
    const text = (document.body?.innerText || "").slice(0, 4000);
    return DEAD.test(text);
  }

  (async function init() {
    const r = await send({ type: "whoami" });
    if (!r || !r.jobId) return; // aba não aberta pelo TENET: não faz nada (use o popup para preencher manualmente)
    jobId = r.jobId;
    info = r.info;
    inherited = r.inherited;
    seq = r.seq;
    if (!inherited) banner("Esperando a página carregar…", "ok");
    // Vaga encerrada: a página carrega, mas mostra "não encontrada". Tira da fila em vez de preencher.
    for (const ms of [1500, 4000]) {
      await wait(ms);
      if (!inherited && isDeadPage()) {
        const c = await send({ type: "closed", jobId });
        applied = true;
        seq = null;
        banner(afterText("Esta vaga foi encerrada e a página não existe mais. Tirei ela da sua fila. Pode fechar esta aba.", c && c.seq), "warn");
        return;
      }
    }
    // Já dizia "candidatura enviada" ao abrir (vaga antiga, texto do anúncio): não é prova de envio agora.
    if (r.first && core.looksSubmitted(document)) ignoreSuccessText = true;
    const name = info ? `${info.title}, ${info.company}. ` : "";
    banner(name + (inherited ? "Se o formulário for este, clique em Preencher esta página." : "Vou abrir e preencher o formulário."), "ok");
    schedule();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  })();

  // Popup pode pedir preenchimento manual em qualquer página.
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg.type === "fill-here") {
      jobId = msg.jobId ?? jobId;
      TenetCard.show();
      fillNow(true).then(() => sendResponse({ ok: true }));
      return true;
    }
  });
})();
