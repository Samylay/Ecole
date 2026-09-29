import { NextResponse } from "next/server";
import { devMailLogEnabled } from "@/lib/server/mailer";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ emailLogin: !devMailLogEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
