import fs from "node:fs";
import path from "node:path";

export const extensionDir = () => path.join(process.cwd(), "extension");

/** Versão da extensão que está no disco. O Chrome continua com a antiga até ela ser recarregada. */
export function extensionVersion(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(extensionDir(), "manifest.json"), "utf8")).version;
  } catch {
    return "";
  }
}
