import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "../proxy";

const call = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(`http://localhost:3777${path}`, { headers: { host: "localhost:3777", ...headers } })).status;

describe("proteção do painel", () => {
  it("só responde a este computador", () => {
    expect(call("/")).toBe(200);
    expect(call("/", { host: "127.0.0.1:3777" })).toBe(200);
    for (const host of ["evil.com:3777", "localhost.evil.com", "127.0.0.1.evil.com:3777", ""]) expect(call("/", { host })).toBe(403);
    expect(call("/api/profile", { host: "evil.com", "x-tenet": "1" })).toBe(403);
  });

  it("a API exige o cabeçalho que outro site não consegue mandar", () => {
    for (const p of ["/api/status", "/api/jobs", "/api/profile", "/api/gmail/authx", "/api/jobs/1/pdf/x"]) {
      expect(call(p)).toBe(403);
      expect(call(p, { "x-tenet": "1" })).toBe(200);
    }
  });

  it("PDF e login do Google abrem sem cabeçalho, mas não a partir de outro site", () => {
    expect(call("/api/jobs/12/pdf", { "sec-fetch-site": "same-origin" })).toBe(200);
    expect(call("/api/jobs/12/pdf", { "sec-fetch-site": "cross-site" })).toBe(403);
    expect(call("/api/gmail/auth", { "sec-fetch-site": "cross-site" })).toBe(403);
    expect(call("/api/gmail/callback?code=x", { "sec-fetch-site": "cross-site" })).toBe(200);
  });
});
