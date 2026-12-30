import "server-only";
import { readBogCallbackReceipt } from "./bog-callback";
import { BogPaymentError, getBogPaymentDetails } from "./bog";
import {
  minorToAmount, moneyToMinor, parseBogPaymentDetails, sanitizeBogPaymentDetails,
} from "./bog-core";
import { finishReportedDelivery } from "./prior-delivery";

// The only writers are the signature-verified handler and the service-only
// retry worker. Receipt-only observations are kept in a separate table.
export type VerifiedCallback = {
  body_hash: string;
  bank_id: string;
  external_id: string | null;
  signed_status: string | null;
  event_at: string | null;
};
type Job = VerifiedCallback & { tries: number };
type Failure = "receipt" | "database" | "delivery" | "mismatch" | "review";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const amount = (minor: number | null) => minor === null ? null : minorToAmount(minor);
const table = "bog_verified_callbacks";

export function normalizeCallback(body: Record<string, unknown>, timestamp: unknown, hash: string): VerifiedCallback | null {
  const id = typeof body.order_id === "string" ? body.order_id.trim() : "";
  const ext = body.external_order_id;
  const status = (body.order_status as { key?: unknown } | undefined)?.key;
  if (!id || id.length > 128 || (ext != null && (typeof ext !== "string" || !uuid.test(ext)))) return null;
  if (status != null && (typeof status !== "string" || !/^[a-z_]{1,48}$/.test(status))) return null;
  return {
    body_hash: hash,
    bank_id: id,
    external_id: typeof ext === "string" ? ext.toLowerCase() : null,
    signed_status: typeof status === "string" ? status : null,
    event_at: typeof timestamp === "string" && Number.isFinite(Date.parse(timestamp))
      ? new Date(timestamp).toISOString() : null,
  };
}

export async function rememberVerifiedCallback(admin: any, event: VerifiedCallback) {
  try {
    const { error } = await admin.from(table).upsert(event, {
      onConflict: "body_hash", ignoreDuplicates: true,
    }).abortSignal(AbortSignal.timeout(3500));
    if (!error) return true;
  } catch { /* Still try the synchronous path if the queue is unavailable. */ }
  console.error("BOG_VERIFIED_INBOX_UNAVAILABLE");
  return false;
}

async function recordOutcome(admin: any, event: VerifiedCallback, failure: Failure | null) {
  const complete = !failure || failure === "review";
  const patch = complete ? { finished_at: new Date().toISOString(), retry_at: null, failure } : { failure };
  const { error } = await admin.from(table).update(patch).eq("body_hash", event.body_hash)
    .is("finished_at", null).abortSignal(AbortSignal.timeout(4000));
  if (error) console.error("BOG_INBOX_UPDATE_FAILED");
}

// Both the initial request and retries enter the exact same receipt + SQL gate.
// Only the webhook may enqueue work. A cron request cannot supply an event.
export async function processVerifiedCallback(
  admin: any, event: VerifiedCallback,
  defer?: (task: () => Promise<void>) => void,
): Promise<number> {
  let stage: Failure = "receipt";
  const report = async (reason: Failure | null) => {
    try { await recordOutcome(admin, event, reason); }
    catch { console.error("BOG_INBOX_UPDATE_FAILED"); }
  };
  try {
    const details = await readBogCallbackReceipt(
      { orderId: event.bank_id, externalOrderId: event.external_id, status: event.signed_status },
      async () => parseBogPaymentDetails(await getBogPaymentDetails(event.bank_id)),
      error => error instanceof BogPaymentError && error.retryable && error.status !== 429,
    );
    // A null receipt might just be unavailable. An ID conflict is never
    // repaired by substituting a local ID or by using browser data.
    if (!details || !uuid.test(details.externalOrderId)) {
      await report("receipt");
      return 502;
    }
    if ((details.status === "completed" && event.signed_status && event.signed_status !== "completed") ||
        (event.signed_status === "completed" && details.status === "rejected")) {
      await report("mismatch");
      return 502;
    }
    stage = "database";
    const { data, error } = await admin.rpc("apply_bog_payment_result_v1", {
      requested_attempt_id: details.externalOrderId,
      requested_provider_payment_id: details.orderId,
      requested_external_order_id: details.externalOrderId,
      requested_payload_sha256: event.body_hash,
      requested_event_at: event.event_at,
      requested_provider_status: details.status,
      requested_capture: details.capture,
      requested_currency: details.currency,
      requested_request_amount: amount(details.requestAmountMinor),
      requested_transfer_amount: amount(details.transferAmountMinor),
      requested_refund_amount: amount(details.refundAmountMinor),
      // A missing completed method must fail the SQL allowlist, even under SQL NULL semantics.
      requested_payment_method: details.paymentMethod ?? (details.status === "completed" ? "" : null),
      requested_payment_option: details.paymentOption,
      requested_transaction_id: details.transactionId,
      requested_has_split: details.hasSplit,
      requested_safe_payload: sanitizeBogPaymentDetails(details),
    }).abortSignal(AbortSignal.timeout(12000));
    if (error || !["applied", "ignored", "manual_review"].includes(data?.processing_status)) {
      await report("database");
      console.error("BOG_CALLBACK_RECONCILIATION_FAILED", { code: error?.code ?? null });
      return 503;
    }
    if (data.processing_status === "manual_review") {
      await report("review");
      console.error("BOG_CALLBACK_REQUIRES_REVIEW");
      return 200;
    }
    const finish = async () => {
      try {
        if (data.processing_status === "applied" && details.status === "completed") {
          await finishReportedDelivery(admin, details, data);
        }
        await report(null);
      } catch {
        await report("delivery");
        console.error("BOG_PRIOR_DELIVERY_NEEDS_REVIEW");
      }
    };
    if (defer) defer(finish);
    else await finish();
    return 200;
  } catch (error) {
    await report(stage);
    console.error("BOG_CALLBACK_TEMPORARY_FAILURE", { stage });
    return error instanceof BogPaymentError && !error.retryable ? 502 : 503;
  }
}

export async function retryVerifiedCallbacks(admin: any) {
  const now = new Date().toISOString();
  const { data, error } = await admin.from(table)
    .select("body_hash,bank_id,external_id,signed_status,event_at,tries")
    .is("finished_at", null).lte("retry_at", now).lt("tries", 8)
    .order("retry_at").limit(4);
  if (error) throw new Error("BOG_INBOX_READ_FAILED");
  const results = await Promise.all((data as Job[]).map(async job => {
    // Atomic compare-and-set lease. If this worker disappears, a later tick
    // can reclaim the row. Identical callbacks are deduplicated by the RPC.
    const lease = await admin.from(table).update({
      tries: job.tries + 1, retry_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    }).eq("body_hash", job.body_hash).eq("tries", job.tries).is("finished_at", null)
      .lte("retry_at", now).select("body_hash").maybeSingle();
    if (lease.error) throw new Error("BOG_INBOX_LEASE_FAILED");
    if (!lease.data) return 0;
    return processVerifiedCallback(admin, job);
  }));
  return { attempted: results.filter(Boolean).length, failed: results.filter(n => n >= 400).length };
}

type Pending = { attempt_id: string; bank_id: string; amount: string | number };

// No payment writes, no bank order creation and no payment RPC in this path.
export async function observePendingReceipts(admin: any) {
  const { data, error } = await admin.rpc("bog_due_receipts_v1");
  if (error) throw new Error("BOG_WATCH_READ_FAILED");
  const observations = await Promise.all((data as Pending[]).map(async row => {
    let outcome = "unavailable";
    try {
      const d = parseBogPaymentDetails(await getBogPaymentDetails(row.bank_id));
      if (d) {
        const matches = d.orderId === row.bank_id && d.externalOrderId === row.attempt_id &&
          d.currency === "GEL" && d.requestAmountMinor !== null && d.requestAmountMinor === moneyToMinor(row.amount);
        if (!matches) outcome = "mismatch";
        else if (d.status === "completed") outcome = "missing";
        else if (d.status === "rejected") outcome = "rejected";
        else if (["created", "processing"].includes(d.status)) outcome = "pending";
        else outcome = "mismatch";
      }
    } catch { /* Throttle even when BOG is unavailable. */ }
    return { attempt_id: row.attempt_id, checked_at: new Date().toISOString(), outcome };
  }));
  if (observations.length) {
    const saved = await admin.from("bog_receipt_checks").upsert(observations, { onConflict: "attempt_id" });
    if (saved.error) throw new Error("BOG_WATCH_WRITE_FAILED");
  }
  return observations.length;
}
