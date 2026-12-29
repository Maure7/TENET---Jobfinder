"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

/** Busca periódica de um endpoint da API. */
export function usePoll<T>(path: string | null, ms = 5000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [path]);
  useEffect(() => {
    load();
    if (!ms) return;
    const t = setInterval(load, ms);
    return () => clearInterval(t);
  }, [load, ms]);
  return { data, error, reload: load };
}

/** A extensão do Chrome marca o <html> com data-tenet-ext quando está instalada. */
export function useExtension() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    const check = () => setVersion(document.documentElement.dataset.tenetExt ?? null);
    check();
    const onMsg = (e: MessageEvent) => {
      if (e.data?.source === "tenet-ext") check();
    };
    window.addEventListener("message", onMsg);
    const t = setTimeout(check, 800);
    return () => {
      window.removeEventListener("message", onMsg);
      clearTimeout(t);
    };
  }, []);
  return version;
}

const LINKEDIN = /^https?:\/\/([^/]+\.)?linkedin\.com\//i;

/** O LinkedIn proíbe extensões que agem no site: lá, a vaga abre na página do painel com as respostas para copiar. */
export function applyUrl(j: { id: number; url: string }) {
  return LINKEDIN.test(j.url) ? `${window.location.origin}/candidatura/${j.id}` : j.url;
}

export function openJobsInChrome(jobs: { id: number; url: string }[], hasExtension: boolean) {
  if (hasExtension) {
    window.postMessage({ source: "tenet-panel", type: "open", jobs: jobs.map((j) => ({ id: j.id, url: applyUrl(j) })) }, "*");
  } else if (jobs[0]) {
    window.open(applyUrl(jobs[0]), "_blank", "noopener");
  }
}

// ---------------------------------------------------------------- envio em sequência
export interface Seq {
  state: "running" | "paused" | "done";
  total: number;
  pos: number;
  sent: number;
  skipped: number;
  closed: number;
  current: { id: number; title: string } | null;
}

/** Versão da extensão com envio em sequência. */
export const hasSequence = (ext: string | null) => {
  const [a = 0, b = 0] = (ext ?? "0").split(".").map(Number);
  return a > 0 || b >= 2;
};

export function useSequence(enabled: boolean) {
  const [seq, setSeq] = useState<Seq | null>(null);
  const post = useCallback((type: string, extra: object = {}) => window.postMessage({ source: "tenet-panel", type, ...extra }, "*"), []);
  useEffect(() => {
    if (!enabled) return;
    const onMsg = (e: MessageEvent) => {
      if (e.source === window && e.data?.source === "tenet-ext" && e.data.type === "seq" && e.data.ok) setSeq(e.data.seq);
    };
    window.addEventListener("message", onMsg);
    post("seq:get");
    const t = setInterval(() => post("seq:get"), 2000);
    return () => {
      window.removeEventListener("message", onMsg);
      clearInterval(t);
    };
  }, [enabled, post]);
  return {
    seq,
    start: (jobs: { id: number; url: string; title: string }[]) => post("seq:start", { jobs: jobs.map((j) => ({ id: j.id, title: j.title, url: applyUrl(j) })) }),
    pause: () => post("seq:pause"),
    resume: () => post("seq:resume"),
    stop: () => post("seq:stop"),
    applied: (jobId: number) => post("applied", { jobId }),
    skip: (jobId: number) => post("skip", { jobId }),
  };
}
