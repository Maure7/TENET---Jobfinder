import { NextResponse } from "next/server";
import { authUrl } from "@/lib/gmail/auth";
import { fail } from "@/lib/http";

export async function GET() {
  try {
    return NextResponse.redirect(authUrl());
  } catch (e) {
    return fail(e);
  }
}
