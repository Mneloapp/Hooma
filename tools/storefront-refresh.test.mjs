import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isApprovedSource } from "../lib/storefront-source.ts";
import { preparationDate } from "../lib/preparation-date.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("store and checkout share the same commercial and media checks", () => {
  const source = {
    platform: "makerworld", commercial_use_allowed: true, media_use_allowed: true,
    license_status: "verified", verified_at: "2026-01-01T00:00:00Z", source_url: "https://makerworld.com/en/models/1",
  };
  assert.equal(isApprovedSource(source), true);
  assert.equal(isApprovedSource({ ...source, platform: "hooma", verified_at: null, source_url: null, license_status: "not_required" }), true);
  for (const patch of [
    { commercial_use_allowed: false }, { media_use_allowed: false }, { verified_at: null },
    { license_status: "pending" }, { license_status: "not_required" }, { source_url: null },
    { source_url: "https://makerworld.com.example.org/" }, { source_url: "http://makerworld.com/" },
  ]) assert.equal(isApprovedSource({ ...source, ...patch }), false);
  assert.match(read("lib/storefront-catalog.ts"), /find\(isApprovedSource\)/);
  const checkout = read("app/auth/actions.ts");
  assert.match(checkout, /sources.filter\(isApprovedSource\)/);
  assert.match(checkout, /variant.material !== material/);
  assert.match(checkout, /variant.available_colors.includes\(color\)/);
  assert.match(checkout, /rpc\("resolve_catalog_price"/);
});

test("preparation dates use the local day and skip weekends and configured closures", () => {
  const fri = new Date("2026-12-25T08:00:00Z");
  assert.equal(preparationDate(fri, []).toISOString(), "2026-12-30T19:59:59.000Z");
  assert.equal(preparationDate(fri, ["2026-12-29"]).toISOString(), "2026-12-31T19:59:59.000Z");
  assert.equal(preparationDate(fri, [], 12).toISOString(), "2026-12-31T19:59:59.000Z");
  assert.equal(preparationDate(new Date("2026-12-27T20:00:00Z"), []).toISOString(), "2026-12-31T19:59:59.000Z");
});

test("recent orders are private to the signed-in customer's own record", () => {
  const file = read("app/account/recent.tsx");
  assert.match(file, /requireRole\("customer"\)/);
  assert.match(file, /eq\("profile_id", profile.id\)/);
  assert.match(file, /eq\("customer_id", customer.id\)/);
  assert.doesNotMatch(file, /createAdminClient/);
  assert.match(file, /ORDER_HISTORY_POSTGREST_FILTER/);
});

test("deals describe only the returned product count and provide an outage state", () => {
  const file = read("app/deals/page.tsx");
  assert.doesNotMatch(file, /დღის 50|50 different products/);
  assert.match(file, /dealProducts.length/);
  assert.match(file, /isPreview \|\|/);
  assert.match(file, /href="\/shop"/);
});

test("signup can return to checkout only on the trusted callback origin", () => {
  assert.match(read("app/auth/actions.ts"), /getString\(formData, "next"\) === "\/checkout" \? "\/checkout" : "\/account"/);
  const route = read("app/auth/confirm/route.ts");
  assert.match(route, /signupReturn\?\.origin === new URL\(origin\).origin/);
  assert.match(route, /signupReturn.pathname === "\/auth\/callback"/);
  assert.match(route, /signupReturn.searchParams.get\("next"\) === "\/checkout"/);
});
