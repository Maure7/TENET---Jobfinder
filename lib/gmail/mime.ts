import fs from "node:fs";
import path from "node:path";

export interface MailInput {
  to: string;
  subject: string;
  body: string;
  attachmentPath?: string | null;
  inReplyTo?: string;
  references?: string;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();

/** Monta um e-mail RFC 2822 (texto + PDF opcional) e devolve em base64url, como a API do Gmail exige. */
export function buildMime(m: MailInput): string {
  const boundary = `tenet_${Math.random().toString(36).slice(2)}`;
  const headers = [`To: ${m.to}`, `Subject: ${encodeHeader(m.subject)}`, "MIME-Version: 1.0"];
  if (m.inReplyTo) headers.push(`In-Reply-To: ${m.inReplyTo}`, `References: ${m.references ?? m.inReplyTo}`);

  const textPart = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap(b64(m.body))].join("\r\n");

  let raw: string;
  if (m.attachmentPath) {
    const name = path.basename(m.attachmentPath);
    const file = fs.readFileSync(m.attachmentPath);
    const attPart = [
      `Content-Type: application/pdf; name="${encodeHeader(name)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "",
      wrap(b64(file)),
    ].join("\r\n");
    raw = [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, textPart, `--${boundary}`, attPart, `--${boundary}--`, ""].join("\r\n");
  } else {
    raw = [...headers, textPart].join("\r\n");
  }
  return Buffer.from(raw).toString("base64url");
}
