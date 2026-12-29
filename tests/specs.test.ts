import os from "node:os";
import { expect, it } from "vitest";
import { gpuFromLspci, readSpecs, specsHtml } from "../lib/specs";

it("reads the graphics card from lspci", () => {
  expect(gpuFromLspci("00:1f.3 Audio device: Intel\n05:00.0 VGA compatible controller: AMD Cezanne [Radeon Vega] (rev c9)")).toBe("AMD Cezanne [Radeon Vega]");
});

it("shows the specs without the machine or user name, and escapes html", () => {
  const html = specsHtml(readSpecs());
  expect(html).toContain("Memory (RAM)");
  expect(html).not.toContain(os.hostname());
  expect(html).not.toContain(os.userInfo().username);
  expect(specsHtml({ ...readSpecs(), video: "<b>" })).not.toContain("<b>");
});
