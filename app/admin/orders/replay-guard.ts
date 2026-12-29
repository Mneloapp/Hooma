import "server-only";

// An unsigned, completed receipt predating a successful callback may mean
// the operator already fulfilled the order outside the dashboard. Check the
// historical event, not the current attempt status. No admin input can opt out.
export async function replayedOrderIds(admin: any, orderIds: string[]) {
  if (!orderIds.length) return new Set<string>();
  const attempts = await admin.from("payment_attempts").select("id,order_id")
    .in("order_id", orderIds).eq("provider", "bog").limit(501);
  if (attempts.error || !attempts.data || attempts.data.length > 500) return null;
  const byAttempt = new Map<string, string>();
  for (const row of attempts.data) byAttempt.set(row.id, row.order_id);
  if (!byAttempt.size) return new Set<string>();
  const history = await admin.from("payment_provider_events").select("payment_attempt_id")
    .in("payment_attempt_id", [...byAttempt.keys()]).eq("provider", "bog")
    .eq("signature_verified", false).eq("receipt_verified", true)
    .eq("failure_reason", "SIGNED_CALLBACK_MISSING_COMPLETED").limit(501);
  if (history.error || !history.data || history.data.length > 500) return null;
  const result = new Set<string>();
  for (const row of history.data) {
    const orderId = byAttempt.get(row.payment_attempt_id);
    if (orderId) result.add(orderId);
  }
  return result;
}
