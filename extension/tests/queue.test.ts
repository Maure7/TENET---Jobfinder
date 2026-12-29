import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Q = createRequire(import.meta.url)("../queue.js");
const jobs = [1, 2, 3].map((id) => ({ id, url: `https://x/${id}`, title: `V${id}` }));

describe("fila do envio em sequência", () => {
  it("anda uma vaga por vez e conta cada resultado", () => {
    let q = Q.start(jobs);
    q = Q.advance(q, 1, "sent");
    q = Q.advance(q, 2, "skipped");
    expect(Q.current(q).id).toBe(3);
    q = Q.advance(q, 3, "closed");
    expect(Q.summary(q)).toEqual({ state: "done", total: 3, pos: 3, sent: 1, skipped: 1, closed: 1, current: null });
  });

  it("ignora aviso repetido ou de outra vaga", () => {
    const q = Q.advance(Q.start(jobs), 1, "sent");
    expect(Q.advance(q, 1, "sent")).toBe(q);
    expect(Q.advance(q, 3, "sent")).toBe(q);
  });

  it("enviar com a fila pausada avança, mas continua pausada", () => {
    const q = Q.advance(Q.pause(Q.start(jobs)), 1, "sent");
    expect([q.state, Q.current(q).id]).toEqual(["paused", 2]);
    expect(Q.resume(q).state).toBe("running");
  });

  it("tira repetidas e aceita lista vazia", () => {
    expect(Q.start([...jobs, jobs[0]]).jobs).toHaveLength(3);
    expect(Q.start([]).state).toBe("done");
    expect(Q.pause(null)).toBe(null);
  });
});
