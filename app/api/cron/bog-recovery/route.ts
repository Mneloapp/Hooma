import { NextResponse } from "next/server";
import { authenticateCronRequest } from "@/lib/cron-auth";
import { retryVerifiedCallbacks, observePendingReceipts } from "@/lib/payments/bog-recovery";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const respond = (status: number, counts = {}) => NextResponse.json(
    { ok: status === 200, ...counts }, { status, headers: { "Cache-Control": "no-store" } },
  );
  if (!authenticateCronRequest(request) || process.env.VERCEL_ENV !== "production") return respond(401);
  const admin = createAdminClient();
  if (!admin) return respond(503);
  const [recovery, checks] = await Promise.allSettled([
    retryVerifiedCallbacks(admin), observePendingReceipts(admin),
  ]);
  if (recovery.status === "rejected" || checks.status === "rejected") {
    console.error("BOG_RECOVERY_CHECK_FAILED");
    return respond(503);
  }
  return respond(recovery.value.failed ? 503 : 200, { ...recovery.value, checked: checks.value });
}
