/* TENET — fila do envio em sequência (lógica pura, usada pelo service worker e pelos testes).
 * Uma vaga por vez. Só avança quando o usuário envia, pula ou quando a vaga está encerrada. */
(function (root) {
  "use strict";

  /** jobs: [{id,url,title}]. Repetidas são ignoradas. */
  function start(jobs) {
    const seen = new Set();
    const list = (jobs || []).filter((j) => j && j.id && j.url && !seen.has(j.id) && seen.add(j.id));
    return { jobs: list, pos: 0, state: list.length ? "running" : "done", sent: 0, skipped: 0, closed: 0 };
  }

  function current(q) {
    return q && q.state !== "done" ? q.jobs[q.pos] || null : null;
  }

  /** outcome: "sent" | "skipped" | "closed". Resultado de outra vaga (ou repetido) não mexe na fila. */
  function advance(q, jobId, outcome) {
    const c = current(q);
    if (!c || c.id !== jobId) return q;
    const pos = q.pos + 1;
    return { ...q, pos, [outcome]: q[outcome] + 1, state: pos >= q.jobs.length ? "done" : q.state };
  }

  function pause(q) {
    return q && q.state === "running" ? { ...q, state: "paused" } : q;
  }

  function resume(q) {
    return q && q.state === "paused" ? { ...q, state: "running" } : q;
  }

  /** Resumo para mostrar no painel e no aviso. */
  function summary(q) {
    if (!q) return null;
    const c = current(q);
    return { state: q.state, total: q.jobs.length, pos: Math.min(q.pos + 1, q.jobs.length), sent: q.sent, skipped: q.skipped, closed: q.closed, current: c ? { id: c.id, title: c.title || "" } : null };
  }

  const api = { start, current, advance, pause, resume, summary };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TenetQueue = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
