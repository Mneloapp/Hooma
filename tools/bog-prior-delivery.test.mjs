import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { finishReportedDelivery, priorDeliveryReference } from "../lib/payments/prior-delivery.ts";

const receipt = { orderId: "bank-1", externalOrderId: "attempt-1", status: "completed" };
const applied = { processing_status: "applied", order_id:"order-1" };
const marker = { created_by:"owner-1", details:{reference:priorDeliveryReference,attempt_id:"attempt-1",bank_id:"bank-1"} };
function memory(overrides = {}) {
  const tables = {
    payment_attempts: { order_id:"order-1" }, order_events: marker,
    orders: { tracking_code:"TESTCODE" }, ...overrides,
  };
  const calls = [], filters = [];
  return {
    calls, filters,
    from(table) {
      return {
        select(){return this;},
        eq(column, value){filters.push([table,column,value]);return this;},
        async maybeSingle(){return {data:tables[table]};},
      };
    },
    async rpc(name,args) {calls.push([name,args]);return { data:"delivered", error:null };}
  };
}
test("automatic completion is limited to the correct paid order, owner and explicit private attestation", async () => {
  const db = memory();
  await finishReportedDelivery(db, receipt, applied);
  assert.deepEqual(db.calls,[["record_bog_prior_delivery_v1",{
    actor_profile_id:"owner-1", requested_order_id:"order-1", requested_tracking:"TESTCODE",
    delivered_on:null,evidence_reference:null,finalize:true,
  }]]);
  for (const [key,value] of [["signature_verified",true],["provider","bog"],["is_customer_visible",false],["test_mode",false],["payment_status","paid"]]) {
    assert.ok(db.filters.some(f=>f[1]===key && f[2]===value));
  }
});
test("no closing on ordinary orders, conflicts, refunds, missing or mismatched evidence", async () => {
  for (const [change,payment,status] of [
    [{order_events:null}], [{payment_attempts:null}], [{orders:null}], [{},receipt,null],
    [{},receipt,{...applied,order_id:"other"}], [{},receipt,{processing_status:"manual_review"}],
    [{},{...receipt,status:"refunded"}], [{order_events:{...marker,created_by:null}}],
    [{order_events:{...marker,details:{...marker.details,reference:"other"}}}],
    [{order_events:{...marker,details:{...marker.details,attempt_id:"other"}}}],
    [{order_events:{...marker,details:{...marker.details,bank_id:"other"}}}],
  ]) {
    const db = memory(change);
    await finishReportedDelivery(db, payment??receipt, status===undefined?applied:status);
    assert.equal(db.calls.length,0);
  }
});
test("a duplicate callback can recover a missed delivery step, and a closed order stays closed",async()=>{
  const db=memory();
  await finishReportedDelivery(db,receipt,{processing_status:"applied",duplicate:true});
  assert.equal(db.calls.length,1);
  const closed=memory({orders:null});
  await finishReportedDelivery(closed,receipt,{processing_status:"applied",duplicate:true});
  assert.equal(closed.calls.length,0);
});
test("manual evidence requires an authenticated owner and never sets paid or creates a print job",()=>{
  const action=readFileSync(new URL("../app/admin/orders/actions.ts",import.meta.url),"utf8").split("export async function reportPriorDelivery")[1];
  assert.match(action,/requirePermission\("orders.manage"\)/);
  assert.match(action,/profile\?\.role !== "owner"/);
  assert.match(action,/actor_profile_id: profile.id/);
  assert.match(action,/input.confirmed !== true/);
  assert.doesNotMatch(action,/apply_bog|print_jobs|payment_status|\.update\(/);
  const route=readFileSync(new URL("../app/api/payments/bog/callback/route.ts",import.meta.url),"utf8");
  assert.match(route,/verifyBogCallbackSignature\(rawBody[\s\S]*await processVerifiedCallback\(admin, verified, task => after\(task\)/);
  const worker=readFileSync(new URL("../lib/payments/bog-recovery.ts",import.meta.url),"utf8");
  assert.match(worker,/apply_bog_payment_result_v1[\s\S]*finishReportedDelivery\(admin[\s\S]*if \(defer\) defer\(finish\)/);
});
