import { portalsWithCounts } from "@/lib/portals";
import { ok } from "@/lib/http";

export async function GET() {
  return ok(portalsWithCounts());
}
