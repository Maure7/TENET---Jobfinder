import { afterEach, expect, it, vi } from "vitest";
import { politeFetch } from "../lib/collectors/types";
import { due } from "../lib/pipeline/scheduler";
import { setState } from "../lib/settings";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("does not wait hours when the computer clock is set back", async () => {
  vi.stubGlobal("fetch", async () => new Response("ok"));
  const now = Date.now();
  await politeFetch("https://example.com", 20);
  vi.spyOn(Date, "now").mockReturnValue(now - 3 * 3600_000);
  const t = performance.now();
  await politeFetch("https://example.com", 20);
  expect(performance.now() - t).toBeLessThan(1000);
});

it("runs when the last run is in the future", () => {
  setState("lastRunAt", new Date(Date.now() + 3600_000).toISOString());
  expect(due()).toBe(true);
  setState("lastRunAt", new Date().toISOString());
  expect(due()).toBe(false);
});
