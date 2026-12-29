import { EMAIL_STATUS_LABEL, listEmails } from "@/lib/gmail/emails";
import { ok } from "@/lib/http";

export async function GET() {
  return ok({ emails: listEmails(), labels: EMAIL_STATUS_LABEL });
}
