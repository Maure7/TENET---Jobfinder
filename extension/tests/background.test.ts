import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Roda o service worker de verdade com um Chrome falso. */
function boot(disk = "1.0.0") {
  const store: Record<string, unknown> = {};
  const local: Record<string, unknown> = {};
  const did = { reloaded: 0, tabs: [] as number[] };
  const listeners: Record<string, (...a: never[]) => unknown> = {};
  const opened: { id: number; url: string }[] = [];
  const calls: string[] = [];
  const on = (n: string) => ({ addListener: (f: never) => (listeners[n] = f) });
  const dir = path.join(__dirname, "..");
  const ctx = vm.createContext({
    console, URL, setTimeout, clearTimeout, btoa,
    fetch: async (url: string) => {
      calls.push(new URL(url).pathname);
      return { ok: true, json: async () => ({ title: "T", company: "C", extension: disk }) };
    },
    chrome: {
      storage: { local: { get: async (k: string) => ({ [k]: local[k] }), set: async (o: object) => void Object.assign(local, o) }, session: { get: async (k: string) => ({ [k]: structuredClone(store[k]) }), set: async (o: object) => void Object.assign(store, structuredClone(o)) } },
      tabs: {
        create: async ({ url }: { url: string }) => {
          const t = { id: 100 + opened.length, url };
          opened.push(t);
          return t;
        },
        update: async (id: number) => ({ id }),
        query: async () => [{ id: 7, url: "http://localhost:3777/fila" }, { id: 8, url: "http://localhost:5173/" }],
        reload: (id: number) => did.tabs.push(id),
        onRemoved: on("removed"),
        onCreated: on("created"),
      },
      runtime: { onMessage: on("message"), onInstalled: on("installed"), getManifest: () => ({ version: "1.0.0" }), reload: () => did.reloaded++ },
    },
  });
  ctx.importScripts = (f: string) => vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(dir, "background.js"), "utf8"), ctx);
  const send = (msg: object, tabId?: number) =>
    new Promise<Record<string, never>>((res) => (listeners.message as unknown as (m: object, s: object, r: unknown) => void)(msg, { tab: { id: tabId } }, res));
  const fire = (n: string, a: unknown) => (listeners[n] as unknown as (a: unknown) => Promise<void>)(a);
  return { send, fire, opened, calls, did };
}

const jobs = [1, 2, 3].map((id) => ({ id, url: `https://x/${id}`, title: `V${id}` }));

describe("service worker: envio em sequência", () => {
  beforeEach(() => void vi.useFakeTimers());

  it("abre a próxima só depois do envio", async () => {
    const b = boot();
    await b.send({ type: "seq:start", jobs });
    expect(b.opened.map((t) => t.url)).toEqual(["https://x/1"]);
    await vi.advanceTimersByTimeAsync(60000);
    expect(b.opened).toHaveLength(1);
    await b.send({ type: "applied", jobId: 1 }, 100);
    await b.send({ type: "applied", jobId: 1 }, 100); // aviso repetido
    expect(b.opened).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(b.opened.map((t) => t.url)).toEqual(["https://x/1", "https://x/2"]);
  });

  it("pausar durante a espera segura a próxima; continuar abre", async () => {
    const b = boot();
    await b.send({ type: "seq:start", jobs });
    await b.send({ type: "applied", jobId: 1 }, 100);
    await b.send({ type: "seq:pause" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(b.opened).toHaveLength(1);
    await b.send({ type: "seq:resume" });
    expect(b.opened).toHaveLength(2);
  });

  it("fechar a aba da vaga atual pausa e não conta como envio", async () => {
    const b = boot();
    await b.send({ type: "seq:start", jobs });
    await b.fire("removed", 100);
    const r = (await b.send({ type: "seq:get" })) as unknown as { seq: { state: string; sent: number } };
    expect(r.seq).toMatchObject({ state: "paused", sent: 0, pos: 1 });
    expect(b.calls).not.toContain("/api/ext/applied");
  });

  it("aba aberta a partir da vaga herda a vaga, e fechar a original não pausa", async () => {
    const b = boot();
    await b.send({ type: "seq:start", jobs });
    await b.fire("created", { id: 500, openerTabId: 100 });
    await b.fire("removed", 100);
    expect(await b.send({ type: "whoami" }, 500)).toMatchObject({ jobId: 1, inherited: true, first: true, seq: { state: "running" } });
    expect(await b.send({ type: "whoami" }, 500)).toMatchObject({ first: false });
    expect(await b.send({ type: "whoami" }, 999)).toEqual({ jobId: null });
  });

  it("pular devolve a vaga para a fila e segue", async () => {
    const b = boot();
    await b.send({ type: "seq:start", jobs });
    await b.send({ type: "skip", jobId: 1 }, 100);
    expect(b.calls).toContain("/api/ext/skipped");
    await vi.advanceTimersByTimeAsync(1000);
    expect(b.opened).toHaveLength(2);
  });
});

describe("service worker: atualização", () => {
  it("recarrega uma vez quando o disco tem outra versão", async () => {
    const b = boot("1.1.0");
    expect(await b.send({ type: "panel:hello" })).toMatchObject({ updating: true });
    expect(await b.send({ type: "panel:hello" })).toMatchObject({ updating: false });
    expect(b.did.reloaded).toBe(1);
  });

  it("não recarrega na mesma versão nem com vaga aberta", async () => {
    const same = boot("1.0.0");
    await same.send({ type: "panel:hello" });
    expect(same.did.reloaded).toBe(0);
    const open = boot("1.1.0");
    await open.send({ type: "seq:start", jobs });
    await open.send({ type: "panel:hello" });
    expect(open.did.reloaded).toBe(0);
  });

  it("ao instalar recarrega só as abas do painel", async () => {
    const b = boot();
    await b.fire("installed", {});
    expect(b.did.tabs).toEqual([7]);
  });
});
