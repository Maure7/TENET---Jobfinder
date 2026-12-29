import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

/** Configuração deste computador. Sem nome da máquina, usuário, IP ou número de série: a imagem vai para a empresa. */
export interface Specs {
  sistema: string;
  processador: string;
  nucleos: string;
  memoria: string;
  video: string;
  disco: string;
}

const GB = 1024 ** 3;

export function gpuFromLspci(text: string): string {
  return text
    .split("\n")
    .filter((l) => /VGA|3D controller|Display controller/i.test(l))
    .map((l) => l.replace(/^.*?controller:\s*/i, "").replace(/\s*\(rev .*\)$/i, "").replace("Advanced Micro Devices, Inc. [AMD/ATI]", "AMD").trim())
    .join(" + ");
}

function systemName(): string {
  try {
    const name = fs.readFileSync("/etc/os-release", "utf8").match(/^PRETTY_NAME="?([^"\n]+)/m)?.[1];
    if (name) return `${name} (Linux), ${os.arch() === "x64" ? "64-bit" : os.arch()}`;
  } catch {}
  return `${os.type()} ${os.release()}, ${os.arch() === "x64" ? "64-bit" : os.arch()}`;
}

export function readSpecs(): Specs {
  const cpus = os.cpus();
  let video = "";
  try {
    video = gpuFromLspci(execFileSync("lspci", { encoding: "utf8", timeout: 3000 }));
  } catch {}
  let disco = "";
  try {
    const d = fs.statfsSync(os.homedir());
    disco = `${Math.round((d.blocks * d.bsize) / GB)} GB total, ${Math.round((d.bavail * d.bsize) / GB)} GB free`;
  } catch {}
  return {
    sistema: systemName(),
    processador: cpus[0]?.model.trim() ?? "",
    nucleos: cpus.length ? `${cpus.length} threads` : "",
    memoria: `${(os.totalmem() / GB).toFixed(1)} GB usable`,
    video,
    disco,
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Página com os dados lidos agora. O print dela é o que vai no formulário. */
export function specsHtml(s: Specs, when = new Date()): string {
  const rows: [string, string][] = [
    ["Operating system", s.sistema],
    ["Processor", [s.processador, s.nucleos].filter(Boolean).join(", ")],
    ["Memory (RAM)", s.memoria],
    ["Graphics", s.video],
    ["Storage", s.disco],
  ];
  return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:36px 40px;background:#fff;color:#1b1826;font:17px/1.45 system-ui,sans-serif}
h1{margin:0 0 22px;font-size:26px}table{width:100%;border-collapse:collapse}
td{padding:13px 0;border-top:1px solid #dcd9e4;vertical-align:top}td:first-child{width:190px;color:#5f5a70}
p{margin:20px 0 0;font-size:14px;color:#5f5a70}</style>
<h1>Computer specifications</h1><table>${rows.filter(([, v]) => v).map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join("")}</table>
<p>Read from this computer by TENET on ${when.toISOString().slice(0, 10)}</p>`;
}
