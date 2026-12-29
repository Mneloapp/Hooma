// Only evidence entered by an active owner through the authenticated action
// below can authorize completion after a delayed bank callback.
export const priorDeliveryReference = "owner-confirmed-delivery/admin-v1";

type ReceiptId = { orderId: string; externalOrderId: string; status: string };

export async function finishReportedDelivery(
  admin: any,
  receipt: ReceiptId,
  result: Record<string, unknown> | null,
) {
  if (receipt.status !== "completed" || result?.processing_status !== "applied") return;
  // Re-read after the callback transaction has committed. A deferred conflict
  // trigger may still have placed the payment on hold. Duplicate callback
  // responses may omit order_id, so resolve it from the verified attempt.
  const attempt = await admin.from("payment_attempts").select("order_id")
    .eq("provider", "bog").eq("id", receipt.externalOrderId)
    .eq("provider_payment_id", receipt.orderId).eq("signature_verified", true)
    .eq("status", "paid").maybeSingle();
  if (attempt.error) throw new Error("ATTEMPT_LOOKUP_FAILED");
  const id = attempt.data?.order_id;
  if (!id || (result.order_id != null && id !== result.order_id)) return;
  const evidence = await admin.from("order_events").select("created_by,details")
    .eq("order_id", id).eq("event_type", "prior_delivery_reported")
    .eq("is_customer_visible", false).eq("event_key", "order:" + id + ":prior_delivery")
    .maybeSingle();
  if (evidence.error) throw new Error("EVIDENCE_LOOKUP_FAILED");
  const marker = evidence.data;
  if (!marker?.created_by || marker.details?.reference !== priorDeliveryReference ||
      marker.details?.attempt_id !== receipt.externalOrderId ||
      marker.details?.bank_id !== receipt.orderId) return;
  const order = await admin.from("orders").select("tracking_code")
    .eq("id", id).eq("payment_status", "paid").eq("test_mode", false)
    .eq("fulfillment_status", "order_received").maybeSingle();
  if (order.error) throw new Error("ORDER_LOOKUP_FAILED");
  if (!order.data?.tracking_code) return;
  // The locked SQL function checks the reporting owner, matching signed
  // receipt and absence of any production, cancellation or refund conflict.
  const prior = await admin.rpc("record_bog_prior_delivery_v1", {
    actor_profile_id: marker.created_by, requested_order_id: id,
    requested_tracking: order.data.tracking_code, delivered_on: null,
    evidence_reference: null, finalize: true,
  });
  if (prior.error) throw new Error("PRIOR_DELIVERY_NEEDS_REVIEW");
}
