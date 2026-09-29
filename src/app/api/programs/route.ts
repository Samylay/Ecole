import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { studentPrograms } from "@/lib/server/programs";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ success: true, programs: studentPrograms(user?.id) }, { headers: { "Cache-Control": "private, no-store" } });
}
