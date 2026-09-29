import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { requestCashPayment } from "@/lib/server/db";
import { clientIp, isRateLimited } from "@/lib/server/rateLimit";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false }, { status: 401 });
  if (user.role !== "student" && user.role !== "parent") return NextResponse.json({ success: false }, { status: 403 });
  if (isRateLimited(`payment-request:${user.id}:${clientIp(request)}`, 10, 5 * 60 * 1000)) return NextResponse.json({ success: false, error: "rate_limited" }, { status: 429 });
  try {
    const body = await request.json() as { programId?: unknown; planId?: unknown };
    if (typeof body.programId !== "string" || typeof body.planId !== "string" || body.programId.length > 128 || body.planId.length > 128) {
      return NextResponse.json({ success: false, error: "invalid_request" }, { status: 400 });
    }
    const payment = requestCashPayment(user.id, body.programId, body.planId);
    return NextResponse.json({ success: true, payment: { id: payment.id, status: payment.status, amountMinor: payment.amount } }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: "plan_unavailable" }, { status: 409 });
  }
}
