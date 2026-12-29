import path from "node:path";
import fs from "node:fs";

export function dataDir(): string {
  const dir = process.env.TENET_DATA ?? path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function dataPath(...parts: string[]): string {
  const p = path.join(dataDir(), ...parts);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  return p;
}
