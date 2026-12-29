import type { NewJob } from "../db/repo";
import { gupyCollector } from "./gupy";
import { linkedinCollector } from "./linkedin";
import { himalayasCollector, jobicyCollector, remoteOkCollector, remotiveCollector, wwrCollector } from "./remote";
import type { Collector } from "./types";

export const COLLECTORS: Collector[] = [gupyCollector, linkedinCollector, remotiveCollector, himalayasCollector, remoteOkCollector, jobicyCollector, wwrCollector];

export const SOURCE_LABEL: Record<string, string> = {
  gupy: "Gupy",
  linkedin: "LinkedIn",
  remotive: "Remotive",
  himalayas: "Himalayas",
  remoteok: "Remote OK",
  jobicy: "Jobicy",
  weworkremotely: "We Work Remotely",
  inhire: "InHire",
  greenhouse: "Greenhouse",
  recruitcrm: "Recruit CRM",
  pagina: "Site da empresa",
  manual: "Manual",
};

export interface CollectResult {
  source: string;
  jobs: NewJob[];
  error?: string;
}

/** Roda os coletores ligados. Falha de uma fonte não para as outras. */
export async function collectAll(enabled: Record<string, boolean>, only?: string[]): Promise<CollectResult[]> {
  const active = COLLECTORS.filter((c) => enabled[c.name] !== false && (!only || only.includes(c.name)));
  return Promise.all(
    active.map(async (c) => {
      try {
        return { source: c.name, jobs: await c.collect() };
      } catch (e) {
        return { source: c.name, jobs: [], error: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
}
