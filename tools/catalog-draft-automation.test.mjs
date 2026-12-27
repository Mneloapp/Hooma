// Run with PGlite installed in an isolated test directory (no network or credentials).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
let PGlite;
try {
  ({ PGlite } = createRequire(import.meta.url)("@electric-sql/pglite"));
} catch (error) {
  if (error.code !== "MODULE_NOT_FOUND") throw error;
}
const sql = file => readFileSync(new URL("../supabase/migrations/" + file, import.meta.url), "utf8");
function fn(file, name) {
  const source = sql(file);
  const start = source.indexOf("create or replace function public." + name + "(");
  assert.ok(start >= 0);
  return source.slice(start, source.indexOf("$$;", source.indexOf("as $$",start) + 5) + 3);
}

test("owner opt-in prepares only current Draft audits, including backlog, without publishing", {
  skip: !PGlite && "Install @electric-sql/pglite in a test directory and set NODE_PATH to its node_modules",
}, async () => {
  const db = new PGlite();
  const get = async q => (await db.query(q)).rows[0];
  const call = async op => (await get("select manage_catalog_drafts_v1('" + op + "') as result")).result;
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      create table profiles(id uuid primary key, role text, is_active boolean);
      insert into profiles values(gen_random_uuid(),'owner',true),(gen_random_uuid(),'customer',true);
      create table products(id uuid primary key default gen_random_uuid(),status text,updated_at timestamptz default now(),
        hooma_name text default 'before',name_ka text, short_description text,short_description_ka text,
        long_description text,long_description_ka text,hero_image text default 'https://test/item',
        gallery_images text[] default array['https://test/item'],catalog_audit_attempted_item_id uuid,
        catalog_audit_completed_at timestamptz default now(),catalog_audit_completed_item_id uuid,
        catalog_audit_applied_at timestamptz,catalog_audit_applied_item_id uuid);
      create table product_variants(id uuid primary key default gen_random_uuid(),product_id uuid,
        updated_at timestamptz default now(),is_active boolean default true,product_dimensions_cm jsonb,
        image text,attributes jsonb,size_label text);
      create table product_sources(product_id uuid,source_url text);
      create table storefront_product_cards(product_id uuid);
      create table audit_log(id bigint generated always as identity primary key,actor_id uuid,
        action text,entity_type text,entity_id text,metadata jsonb);
      create table catalog_product_audit_jobs(id uuid primary key,created_by uuid);
      create table catalog_product_audit_items(id uuid primary key,product_id uuid,job_id uuid,status text,
        review_visible boolean default true, processed_at timestamptz default now(),reviewed_at timestamptz,
        reviewed_by uuid,error_message text,review_overrides jsonb,warnings text[],confidence numeric,
        suggestion jsonb,current_snapshot jsonb);
      create function refresh_catalog_product_audit_job_counters(uuid) returns void language sql as $$select null::void$$;
      insert into catalog_product_audit_jobs select gen_random_uuid(),id from profiles where role='owner';
      create function fixture(state text, result text) returns uuid language plpgsql as $$
      declare k uuid:=gen_random_uuid(); pid uuid;
      begin
        insert into products(status,catalog_audit_attempted_item_id,catalog_audit_completed_item_id)
          values(state,k,k) returning id into pid;
        insert into product_sources values(pid,'https://test/source');
        insert into product_variants(product_id) values(pid);
        insert into catalog_product_audit_items(id,product_id,job_id,status,current_snapshot,suggestion,warnings)
          select k,p.id,j.id,result,jsonb_build_object('variant_id',v.id,'variant_updated_at',v.updated_at,
          'name_en',p.hooma_name,'hero_image',p.hero_image,'gallery_images',p.gallery_images,
          'reference_url','https://test/source','product_updated_at',p.updated_at),
          '{"name_en":"New name","name_ka":"სახელი","description_en":"A full description","description_ka":"სრული აღწერა",
          "dimensions_mm":{"x":20,"y":25,"z":30},"kept_image_urls":["https://test/item"],"hero_image_url":"https://test/item"}',
          array['approximate'] from products p join product_variants v on v.product_id=p.id
          cross join catalog_product_audit_jobs j where p.id=pid;
        return pid;
      end;$$;`);
    await db.exec(fn("20260721000200_catalog_audit_review_controls.sql","apply_catalog_product_audit_item_v2"));
    await db.exec(fn("20260729000300_manager_approved_storefront_gate.sql","apply_catalog_product_audit_item_v1"));
    await db.exec(sql("20261227210000_audit_draft_automation.sql"));
    await db.exec(sql("20261227211000_bound_draft_backfill.sql"));
    const user = role => db.exec("select set_config('test.uid',id::text,false) from profiles where role='"+role+"'");
    await user("customer");
    await assert.rejects(call("enable"), /administrator/);
    await user("owner");
    await db.exec("select fixture('draft','ready'),fixture('active','ready'),fixture('archived','ready'),fixture('draft','rejected')");
    await db.exec("update products set updated_at=now()+interval '1 day'");
    await db.exec("select fixture('draft','ready')");
    await db.exec("update products set hooma_name='user edit', updated_at=now()+interval '1 hour' where updated_at<=now()");
    assert.equal((await call("batch")).prepared,0);
    await call("enable");
    assert.equal((await call("batch")).prepared,1);
    assert.equal((await call("batch")).prepared,0);
    await db.exec("select fixture('draft','processing'),fixture('active','processing')");
    await db.exec("update catalog_product_audit_items set status='ready' where status='processing'");
    assert.deepEqual(await get("select count(*)::int n from products where status='draft' and hooma_name='New name'"),{n:2});
    assert.equal((await get("select count(*)::int n from products where status<>'draft' and catalog_audit_applied_at is not null")).n,0);
    assert.equal((await get("select count(*)::int n from audit_log where metadata->>'mode'='automatic_draft'")).n,2);
    assert.equal((await get("select count(*)::int n from product_variants where product_dimensions_cm->>'approximate'='true'")).n,2);
    await call("disable");
    await db.exec("select fixture('draft','processing')");
    await db.exec("update catalog_product_audit_items set status='ready' where status='processing'");
    assert.equal((await get("select count(*)::int n from catalog_product_audit_items where status='applied' and reviewed_by is null")).n,2);
    await db.exec("select fixture('draft','ready') from generate_series(1,26)");
    await call("enable");
    const first = await call("batch");
    assert.equal(first.scanned,25);
    assert.ok(first.next);
    const second = (await db.query("select manage_catalog_drafts_v1('batch',$1) as result",[first.next])).rows[0].result;
    assert.equal(second.next,null);
    assert.equal(first.prepared+second.prepared,27);
  } finally { await db.close(); }
});
