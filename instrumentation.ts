export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.TENET_NO_SCHEDULER === "1") return;
  const { startScheduler } = await import("./lib/pipeline/scheduler");
  const { registerGmailHooks } = await import("./lib/gmail/hooks");
  const { resetInterruptedApprovals } = await import("./lib/companies");
  resetInterruptedApprovals();
  const { seedFollowed } = await import("./lib/companies/seed");
  seedFollowed();
  registerGmailHooks();
  startScheduler();
}
