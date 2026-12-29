import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { handleCallback } from "@/lib/gmail/auth";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const err = req.nextUrl.searchParams.get("error");
  if (err || !code) return NextResponse.redirect(new URL(`/config?gmail=erro`, req.url));
  try {
    await handleCallback(code, req.nextUrl.searchParams.get("state"));
    return NextResponse.redirect(new URL(`/config?gmail=ok`, req.url));
  } catch {
    return NextResponse.redirect(new URL(`/config?gmail=erro`, req.url));
  }
}
