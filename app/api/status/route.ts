import { appliedToday, countByStatus } from "@/lib/db/repo";
import { aiCallsToday, aiUsageToday } from "@/lib/ai/claude";
import { gmailStatus } from "@/lib/gmail/auth";
import { readyEmailsCount } from "@/lib/gmail/emails";
import { getRunState } from "@/lib/pipeline/run";
import { extensionDir, extensionVersion } from "@/lib/extension";
import { isExampleProfile, loadProfile } from "@/lib/profile";
import { getSettings, getState } from "@/lib/settings";
import { ok } from "@/lib/http";

export async function GET() {
  const run = getRunState();
  return ok({
    counts: countByStatus(),
    appliedToday: appliedToday(),
    readyEmails: readyEmailsCount(),
    aiCallsToday: aiCallsToday(),
    ai: aiUsageToday(),
    settings: getSettings(),
    gmail: gmailStatus(),
    name: loadProfile().pessoal.nome_completo.split(" ")[0],
    example: isExampleProfile(),
    extension: extensionVersion(),
    extensionPath: extensionDir(),
    running: run.running,
    step: run.step,
    lastReport: run.lastReport,
    lastRunAt: getState<string | null>("lastRunAt", null),
  });
}
