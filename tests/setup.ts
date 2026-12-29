import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach } from "vitest";
import { resetDbForTests } from "../lib/db/client";

/** Cada teste usa uma pasta de dados temporária e uma pessoa fictícia (nunca data/perfil.json). */
const profile = JSON.parse(fs.readFileSync(path.join(process.cwd(), "perfil.example.json"), "utf8"));
profile.pessoal.nome_completo = "João Teste Pereira";
profile.contato.email = "joao@example.org";

beforeEach(() => {
  resetDbForTests();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tenet-test-"));
  fs.writeFileSync(path.join(dir, "perfil.json"), JSON.stringify(profile));
  process.env.TENET_DATA = dir;
});
