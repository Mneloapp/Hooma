import assert from "node:assert/strict";
import { generateKeyPairSync, sign, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import * as core from "../lib/payments/bog-core.ts";
import * as callback from "../lib/payments/bog-callback.ts";
import * as prior from "../lib/payments/prior-delivery.ts";

// Execute the real handlers against isolated provider and database doubles.
// No network, deployment credentials, real customer information or printer.
function load(path, deps, env = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exp = {};
  Function("require", "exports", "process", outputText)(key => {
    assert.ok(Object.hasOwn(deps, key), "unexpected import " + key);
    return deps[key];
  }, exp, { env });
  return exp;
}
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const external = "af30899d-81a1-4d1e-a574-e519235d00d6";
const order = { order_id: "demo-order", external_order_id: external, order_status: { key: "completed" } };
const raw = JSON.stringify({ event: "order_payment", body: { ...order, customer: "do-not-save" } });
const receipt = {
  ...order, capture: "automatic", split: null,
  purchase_units: { currency_code: "GEL", request_amount: 10.70, transfer_amount: 10.70, refund_amount: 0 },
  payment_detail: { transfer_method: { key: "card" }, payment_option: "direct_debit", transaction_id: "test" },
};
const signed = body => sign("RSA-SHA256", Buffer.from(body), keys.privateKey).toString("base64");
function fixture() {
  const state = { queue: [], reads: 0, writes: [], observations: [], tasks: [], result: "applied", receipt };
  const admin = {
    from(table) {
      if (table === "bog_receipt_checks") return { upsert(rows) { state.observations.push(...rows); return {}; } };
      if (table === "payment_attempts") return {
        select() { return this; }, eq() { return this; }, maybeSingle() { return { data: null, error: state.deliveryDown }; },
      };
      assert.equal(table, "bog_verified_callbacks");
      const predicates = [];
      let patch;
      const execute = () => {
        const rows = state.queue.filter(j => predicates.every(p => p(j)));
        if (patch) rows.forEach(j => Object.assign(j, patch));
        return { data: rows.map(j => ({ ...j })) };
      };
      return {
        upsert(evt, opts) {
          assert.deepEqual(opts, { onConflict: "body_hash", ignoreDuplicates: true });
          if (!state.queue.some(j => j.body_hash === evt.body_hash)) {
            state.queue.push({ ...evt, tries: 0, finished_at: null, retry_at: "2000-01-01" });
          }
          return this;
        },
        update(changes) { patch = changes; return this; },
        eq(k, v) { predicates.push(j => j[k] === v); return this; },
        is(k, v) { return this.eq(k, v); },
        lt(k, v) { predicates.push(j => j[k] < v); return this; },
        lte(k, v) { predicates.push(j => j[k] <= v); return this; },
        select() { return this; }, order() { return this; },
        limit(n) { return { data: execute().data.slice(0, n) }; },
        maybeSingle() { return { data: execute().data[0] ?? null }; },
        abortSignal() { return execute(); },
      };
    },
    rpc(name, args) {
      if (name === "bog_due_receipts_v1") return { data: [{ attempt_id: external, bank_id: order.order_id, amount: 10.70 }] };
      assert.equal(name, "apply_bog_payment_result_v1");
      state.writes.push(args);
      return { abortSignal: () => ({ data: { processing_status: state.result }, error: state.dbDown }) };
    },
  };
  const bank = {
    BogPaymentError: class extends Error {},
    getBogCallbackPublicKey: () => keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
    getBogPaymentDetails: async () => {
      state.reads++;
      if (state.offline) throw new Error("offline");
      return state.receipt;
    },
  };
  const worker = load("lib/payments/bog-recovery.ts", {
    "server-only": {}, "./bog-core": core, "./bog-callback": callback, "./bog": bank, "./prior-delivery": prior,
  });
  const deps = {
    "next/server": { NextResponse: Response, after: task => state.tasks.push(task) },
    "@/lib/supabase/admin": { createAdminClient: () => admin }, "@/lib/payments/bog-recovery": worker,
    "@/lib/payments/bog-core": core, "@/lib/payments/bog": bank,
  };
  const { POST } = load("app/api/payments/bog/callback/route.ts", deps);
  state.post = async (body = raw, signature = signed(body)) => {
    const res = await POST(new Request("https://example.test/", {
      method: "POST", body, headers: signature ? { "Callback-Signature": signature } : {},
    }));
    for (const task of state.tasks.splice(0)) await task();
    return res.status;
  };
  state.retry = () => worker.retryVerifiedCallbacks(admin);
  state.observe = () => worker.observePendingReceipts(admin);
  state.tick = async (env, token) => {
    const auth = load("lib/cron-auth.ts", { "server-only": {}, "node:crypto": { timingSafeEqual } }, env);
    const { GET } = load("app/api/cron/bog-recovery/route.ts", { ...deps, "@/lib/cron-auth": auth }, env);
    return GET(new Request("https://example.test/?order_id=ignore", { headers: { authorization: "Bearer " + token } }));
  };
  return state;
}

test("missing, modified and malformed callback requests cannot enqueue payment work", async () => {
  const s = fixture();
  assert.equal(await s.post(raw, null), 401);
  assert.equal(await s.post(raw + " ", signed(raw)), 401);
  assert.equal(await s.post("garbage"), 400);
  assert.equal(await s.post("a".repeat(262145), null), 413);
  assert.deepEqual([s.queue.length, s.writes.length, s.reads], [0, 0, 0]);
});

test("a replay uses the same RPC idempotency key and leaves a single minimal event", async () => {
  const s = fixture();
  assert.equal(await s.post(), 200);
  assert.equal(await s.post(), 200);
  assert.equal(s.queue.length, 1);
  assert.ok(s.queue[0].finished_at);
  assert.equal(JSON.stringify(s.queue).includes("do-not-save"), false);
  assert.equal(s.writes.length, 2);
  assert.deepEqual(s.writes[0], s.writes[1]);
  assert.equal(s.writes[0].requested_payload_sha256, core.sha256Hex(Buffer.from(raw)));
  assert.equal(s.writes[0].requested_transfer_amount, 10.7);
  assert.equal((await s.retry()).attempted, 0);
});

test("a receipt outage keeps signed evidence, and concurrent workers acquire one lease", async () => {
  const s = fixture();
  s.offline = true;
  assert.equal(await s.post(), 503);
  assert.equal(s.queue[0].failure, "receipt");
  assert.equal(s.writes.length, 0);
  s.offline = false;
  const workers = await Promise.all([s.retry(), s.retry()]);
  assert.equal(workers[0].attempted + workers[1].attempted, 1);
  assert.equal(s.writes.length, 1);
  assert.ok(s.queue[0].finished_at);
});

test("transaction failure retries, but a manual review cannot be retried into paid", async () => {
  const s = fixture();
  s.dbDown = { code: "timeout" };
  assert.equal(await s.post(), 503);
  assert.equal(s.queue[0].failure, "database");
  s.dbDown = null;
  s.result = "manual_review";
  assert.equal((await s.retry()).attempted, 1);
  assert.equal(s.queue[0].failure, "review");
  assert.equal((await s.retry()).attempted, 0);
});

test("mismatched IDs and contradictory settlement statuses stop at the receipt gate", async () => {
  const s = fixture();
  s.receipt = { ...receipt, external_order_id: "df30899d-81a1-4d1e-a574-e519235d00d6" };
  assert.equal(await s.post(), 502);
  s.receipt = { ...receipt, order_status: { key: "rejected" } };
  assert.equal(await s.post(), 502);
  s.receipt = receipt;
  assert.equal(await s.post(raw.replace("completed", "rejected")), 502);
  assert.equal(s.writes.length, 0);
  s.queue.forEach(j => { j.tries = 8; });
  assert.equal((await s.retry()).attempted, 0);
});

test("delivery lookup failure is recoverable after the bank has been acknowledged", async () => {
  const s = fixture();
  s.deliveryDown = true;
  assert.equal(await s.post(), 200);
  assert.equal(s.queue[0].failure, "delivery");
  s.deliveryDown = false;
  await s.retry();
  assert.ok(s.queue[0].finished_at);
  assert.deepEqual(s.writes[0], s.writes[1]);
});

test("a receipt-only check never invokes settlement, including incorrect amounts and outages", async () => {
  const s = fixture();
  await s.observe();
  s.receipt = { ...receipt, purchase_units: { ...receipt.purchase_units, request_amount: 10.69 } };
  await s.observe();
  s.offline = true;
  await s.observe();
  assert.deepEqual(s.observations.map(x => x.outcome), ["missing", "mismatch", "unavailable"]);
  assert.equal(s.queue.length + s.writes.length, 0);
});

test("only authenticated production ticks inspect receipts and cannot supply events via query string", async () => {
  const s = fixture();
  const env = { VERCEL_ENV: "production", CRON_SECRET: "test" };
  assert.equal((await s.tick({ ...env, VERCEL_ENV: "preview" }, "test")).status, 401);
  assert.equal((await s.tick(env, "bad")).status, 401);
  assert.equal((await s.tick({ VERCEL_ENV: "production" }, "")).status, 401);
  assert.equal(s.reads, 0);
  const r = await s.tick(env, "test");
  assert.equal(r.status, 200);
  assert.equal((await r.json()).checked, 1);
  assert.equal(s.queue.length + s.writes.length, 0);
});
