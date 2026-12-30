import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as availability from "../lib/auth/availability.ts";
import * as permissions from "../lib/auth/permissions.ts";

const require = createRequire(import.meta.url);
const { NextRequest, NextResponse } = require("next/server");

// Run the actual gate against a stub Supabase client without touching live sessions.
function load(relativePath, deps) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  Function("require", "exports", outputText)((key) => {
    assert.ok(key in deps, key);
    return deps[key];
  }, exports);
  return exports;
}

async function gate({ path = "/account", sessionError = null, profileError = null, role = "customer", active = true } = {}) {
  const signOuts = [];
  const { middleware } = load("../middleware.ts", {
    "next/server": { NextResponse },
    "@/lib/auth/permissions": permissions,
    "@/lib/auth/availability": availability,
    "@/lib/supabase/config": { isSupabaseConfigured: () => true },
    "@supabase/ssr": {
      createServerClient(_url, _key, { cookies }) {
        return {
          auth: {
            async getUser() {
              if (sessionError) return { data: { user: null }, error: sessionError };
              cookies.setAll([{ name: "refresh-test", value: "rotated", options: { path: "/" } }]);
              return { data: { user: { id: "fixture" } }, error: null };
            },
            async signOut(options) { signOuts.push(options); },
          },
          from(table) {
            assert.equal(table, "profiles");
            return {
              select() { return this; },
              eq(field, id) { assert.equal(field, "id"); assert.equal(id, "fixture"); return this; },
              async maybeSingle() {
                return { data: profileError ? null : { role, is_active: active }, error: profileError };
              },
            };
          },
        };
      },
    },
  });
  const response = await middleware(new NextRequest("https://example.org" + path));
  return { response, signOuts };
}

test("auth timeouts fail closed, while an absent session still reaches login", async () => {
  for (const status of [0, 408, 429, 500, 504]) {
    const { response, signOuts } = await gate({ sessionError: { status } });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("retry-after"), "15");
    assert.deepEqual(signOuts, []);
  }
  const { response } = await gate({ sessionError: { status: 400, name: "AuthSessionMissingError" } });
  assert.equal(response.headers.get("location"), "https://example.org/login?next=%2Faccount");
});

test("transient profile errors preserve the rotated cookie without admitting the request", async () => {
  for (const path of ["/admin/orders", "/checkout", "/account"]) {
    const { response, signOuts } = await gate({ path, profileError: { code: "PGRST003" } });
    assert.equal(response.status, 503);
    assert.equal(response.cookies.get("refresh-test").value, "rotated");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(response.headers.get("x-middleware-next"), null);
    assert.deepEqual(signOuts, []);
  }
});

test("role checks still apply and disabled profiles can only sign out locally", async () => {
  const disabled = await gate({ active: false });
  assert.deepEqual(disabled.signOuts, [{ scope: "local" }]);
  assert.equal(disabled.response.status, 307);
  assert.equal((await gate({ path: "/admin/orders" })).response.headers.get("location"), "https://example.org/account");
  assert.equal((await gate({ path: "/admin/orders", role: "owner" })).response.status, 200);
  assert.equal((await gate()).response.status, 200);
});

test("wrong credentials, throttling and service errors have separate sign-in guidance", () => {
  const msg = availability.loginFailureMessage;
  assert.match(msg({ status: 400 }, true), /პაროლი/);
  assert.match(msg({ status: 504 }, true), /დროებით/);
  assert.match(msg({ status: 429 }, false), /Too many/);
  assert.match(msg({ name: "AuthRetryableFetchError" }, false), /temporarily/);
});

test("a failed offer refresh is not cached and successful reads share a day-scoped entry", async () => {
  let calls = 0;
  const deals = load("../lib/daily-deals.ts", {
    "server-only": {},
    "@/lib/storefront-cache": { STOREFRONT_CATALOG_CACHE_TAG: "catalog" },
    "next/cache": {
      unstable_cache(fn, _key, options) {
        assert.deepEqual(options, { revalidate: 60, tags: ["catalog"] });
        const cache = new Map();
        return async date => {
          assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
          if (!cache.has(date)) cache.set(date, await fn(date));
          return cache.get(date);
        };
      },
    },
    "@/lib/supabase/admin": {
      createAdminClient() {
        return {
          rpc() {
            return { abortSignal(signal) {
              assert.ok(signal instanceof AbortSignal);
              return { error: ++calls === 1 ? { message: "timeout" } : null };
            } };
          },
          from() {
            return {
              select() { return this; }, eq() { return this; }, order() { return this; },
              abortSignal() { return { data: [], error: null }; },
            };
          },
        };
      },
    },
  });
  assert.equal(deals.getTbilisiDate(new Date("2026-12-30T20:00:00Z")), "2026-12-31");
  assert.equal((await deals.getDailyDeals()).isPreview, true);
  assert.equal((await deals.getDailyDeals()).isPreview, false);
  await deals.getDailyDeals();
  assert.equal(calls, 2);
});
