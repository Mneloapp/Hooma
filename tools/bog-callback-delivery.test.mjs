import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bogCallbackOrigin, describeBogReview, readBogCallbackReceipt } from "../lib/payments/bog-callback.ts";

const signed = { orderId: "b", externalOrderId: "a", status: "completed" };
const noop = async () => {};
test("only the production www alias is canonicalized", () => {
  assert.equal(bogCallbackOrigin("https://www.hooma.ge"), "https://hooma.ge");
  for (const url of ["https://hooma.ge", "https://example.invalid", "https://www.hooma.ge.example.invalid"]) {
    assert.equal(bogCallbackOrigin(url), url);
  }
});
test("read once more when the receipt trails the signed payment, then stop", async () => {
  let reads = 0;
  const result = await readBogCallbackReceipt(signed, async () =>
    ++reads === 1 ? { ...signed, status:"processing" } : signed, () => false, noop);
  assert.equal(result, signed);
  assert.equal(reads, 2);
  reads = 0;
  await assert.rejects(readBogCallbackReceipt(signed, async () => {
    reads++;
    return { ...signed, status:"created" };
  }, () => false, noop), /NOT_CURRENT/);
  assert.equal(reads, 2);
});
test("the newer refund wins, and a lagging receipt cannot re-apply payment", async () => {
  const refund = { ...signed, status:"refunded" };
  assert.equal(await readBogCallbackReceipt(signed, async () => refund, () => false, noop), refund);
  await assert.rejects(readBogCallbackReceipt(refund, async () => signed, () => false, noop), /NOT_CURRENT/);
});
test("provider and external IDs must match, absent optional ID supported", async () => {
  for (const invalid of [null, {...signed,orderId:"other"}, {...signed,externalOrderId:"other"}]) {
    assert.equal(await readBogCallbackReceipt(signed, async () => invalid, () => true, noop), null);
  }
  assert.equal(await readBogCallbackReceipt({...signed,externalOrderId:undefined}, async () => signed, () => false, noop), signed);
});
test("a transient read may recover and nonretryable errors stop immediately", async () => {
  for (const retry of [true,false]) {
    let reads = 0;
    const result = readBogCallbackReceipt(signed, async () => {
      if (++reads === 1) throw new Error("unavailable");
      return signed;
    }, () => retry, noop);
    if (retry) assert.equal(await result, signed);
    else await assert.rejects(result, /unavailable/);
    assert.equal(reads, retry ? 2 : 1);
  }
});
test("diagnosis distinguishes absent evidence from a verified conflict", () => {
  const receipt = {receipt_verified:true,signature_verified:false,processing_status:"manual_review",
    provider_status:"completed",failure_reason:"SIGNED_CALLBACK_MISSING_COMPLETED"};
  assert.equal(describeBogReview([receipt]).signed, undefined);
  const conflict = {...receipt, signature_verified:true, failure_reason:"CURRENCY_MISMATCH"};
  assert.equal(describeBogReview([receipt,conflict]).reason, "CURRENCY_MISMATCH");
  assert.equal(describeBogReview([]).receipt, undefined);
});
test("both production entry points consult replay history before invoking the workflow", () => {
  const source = readFileSync(new URL("../app/admin/orders/actions.ts", import.meta.url), "utf8");
  const [move, confirm] = source.split("export async function moveOrderKanbanAction")[1].split("export async function confirmOrderForProductionAction");
  for (const handler of [move,confirm]) {
    assert.match(handler, /await replayedOrderIds[\s\S]*confirm_order_for_manual_production/);
  }
  assert.match(move,/profile.role !== "owner"/);
  assert.match(move,/input.unfulfilledTracking !== order.tracking_code/);
  assert.doesNotMatch(source,/apply_bog_payment_result_v1/);
});
