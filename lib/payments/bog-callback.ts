// Used only after validating the signature over the original request bytes.
// Keep production callbacks off the www redirect, including for Hooma+.
export function bogCallbackOrigin(origin: string) {
  return origin === "https://www.hooma.ge" ? "https://hooma.ge" : origin;
}

type Receipt = { orderId: string; externalOrderId: string; status: string };

function mayBeBehind(signedStatus: unknown, actual: string) {
  const settled = ["completed", "rejected", "refund_requested", "refunded", "refunded_partially"];
  if (typeof signedStatus !== "string" || !settled.includes(signedStatus)) return false;
  if (actual === "created" || actual === "processing") return true;
  // Never apply a completed payment in response to a refund notification
  // while the provider's read model still reports the old payment.
  if (signedStatus.startsWith("refund") && actual === "completed") return true;
  return signedStatus === "refunded" && ["refund_requested", "refunded_partially"].includes(actual);
}

export async function readBogCallbackReceipt<T extends Receipt>(
  signed: { orderId: string; externalOrderId: unknown; status: unknown },
  read: () => Promise<T | null>,
  transient: (error: unknown) => boolean,
  pause = () => new Promise<void>(resolve => setTimeout(resolve, 450)),
): Promise<T | null> {
  // Retry the read once. Do not retry writes, retry HTTP 429, substitute
  // callback fields for receipt fields, or acknowledge a stale snapshot.
  for (let pass = 0; pass < 2; pass++) {
    if (pass) await pause();
    let receipt: T | null;
    try {
      receipt = await read();
    } catch (error) {
      if (pass || !transient(error)) throw error;
      continue;
    }
    if (!receipt || receipt.orderId !== signed.orderId) return null;
    if (signed.externalOrderId != null && signed.externalOrderId !== receipt.externalOrderId) return null;
    if (!mayBeBehind(signed.status, receipt.status)) return receipt;
  }
  throw new Error("BOG_RECEIPT_NOT_CURRENT");
}

export type BogEvent = {
  provider_status: string | null;
  signature_verified: boolean;
  receipt_verified: boolean;
  processing_status: string;
  failure_reason: string | null;
  received_at: string;
};

// Events for a single matched attempt and provider ID, newest first.
// A rejected signature or redirect may leave no row. Never infer non-delivery.
export function describeBogReview(events: BogEvent[]) {
  const signed = events.find(e => e.signature_verified);
  const applied = events.find(e => e.signature_verified && e.receipt_verified &&
    e.provider_status === "completed" && e.processing_status === "applied");
  const receipt = events.find(e => e.receipt_verified);
  const conflict = events.find(e => e.processing_status === "manual_review" &&
    e.failure_reason !== "SIGNED_CALLBACK_MISSING_COMPLETED");
  if (applied || conflict) return {
    receipt, signed, message: "საჭიროა გადახდის ისტორიის შედარება. შეტყობინების გამეორებამდე გადაამოწმე შეუსაბამობა.",
    reason: conflict?.failure_reason ?? null,
  };
  if (receipt?.provider_status === "completed" &&
      receipt.failure_reason === "SIGNED_CALLBACK_MISSING_COMPLETED" && !signed) {
    return { receipt, signed, message: "ქვითარი დასრულებულია. ხელმოწერილი დასტური ისტორიაში არ ჩანს. ბანკს სთხოვე გაგზავნის ისტორია.", reason: null };
  }
  return { receipt, signed, message: "გადახდის საბოლოო დასტური არ ჩანს. შეადარე ქვითარი და ბანკის პასუხი.", reason: null };
}
