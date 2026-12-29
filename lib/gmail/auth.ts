import crypto from "node:crypto";
import fs from "node:fs";
import { google } from "googleapis";
import { dataPath } from "../paths";

export const REDIRECT_URI = `http://localhost:${process.env.PORT ?? 3777}/api/gmail/callback`;
export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
];

export type GmailStatus = "nao_configurado" | "desconectado" | "conectado";

const credPath = () => dataPath("google", "credentials.json");
const tokenPath = () => dataPath("google", "token.json");

interface Creds {
  client_id: string;
  client_secret: string;
}

function readCreds(): Creds | null {
  if (!fs.existsSync(credPath())) return null;
  const raw = JSON.parse(fs.readFileSync(credPath(), "utf8"));
  const c = raw.installed ?? raw.web ?? raw;
  return c.client_id && c.client_secret ? { client_id: c.client_id, client_secret: c.client_secret } : null;
}

export function gmailStatus(): GmailStatus {
  if (!readCreds()) return "nao_configurado";
  if (!fs.existsSync(tokenPath())) return "desconectado";
  return "conectado";
}

export function oauthClient() {
  const c = readCreds();
  if (!c) throw new Error("Gmail não configurado: falta data/google/credentials.json");
  const client = new google.auth.OAuth2(c.client_id, c.client_secret, REDIRECT_URI);
  if (fs.existsSync(tokenPath())) client.setCredentials(JSON.parse(fs.readFileSync(tokenPath(), "utf8")));
  client.on("tokens", (t) => {
    const prev = fs.existsSync(tokenPath()) ? JSON.parse(fs.readFileSync(tokenPath(), "utf8")) : {};
    fs.writeFileSync(tokenPath(), JSON.stringify({ ...prev, ...t }, null, 2), { mode: 0o600 });
  });
  return client;
}

// No globalThis porque o Next carrega este módulo mais de uma vez (ida e volta são rotas diferentes).
const pending = globalThis as unknown as { __tenetOauthState?: string };

export function authUrl(): string {
  pending.__tenetOauthState = crypto.randomBytes(24).toString("hex");
  return oauthClient().generateAuthUrl({ access_type: "offline", prompt: "consent", scope: SCOPES, state: pending.__tenetOauthState });
}

/** Só aceita a volta do login que este painel começou: sem isso, um link poderia ligar o TENET à conta de outra pessoa. */
export async function handleCallback(code: string, state: string | null): Promise<void> {
  const expected = pending.__tenetOauthState;
  pending.__tenetOauthState = undefined;
  if (!expected || state !== expected) throw new Error("Este login não começou no painel. Clique em Conectar Gmail de novo.");
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  fs.writeFileSync(tokenPath(), JSON.stringify(tokens, null, 2), { mode: 0o600 });
}

/** Salva o credentials.json enviado pelo painel. */
export function saveCredentials(json: string): void {
  const parsed = JSON.parse(json);
  const c = parsed.installed ?? parsed.web ?? parsed;
  if (!c.client_id || !c.client_secret) throw new Error("Arquivo não parece um credentials.json do Google (faltam client_id/client_secret)");
  fs.writeFileSync(credPath(), JSON.stringify(parsed, null, 2), { mode: 0o600 });
}

export function disconnect(): void {
  if (fs.existsSync(tokenPath())) fs.unlinkSync(tokenPath());
}

export function gmail() {
  return google.gmail({ version: "v1", auth: oauthClient() });
}

/** Token revogado/expirado → apaga para o painel mostrar "Reconectar Gmail". */
export function handleAuthError(e: unknown): never {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid_grant|unauthorized|invalid_token|Token has been expired/i.test(msg)) disconnect();
  throw e;
}
