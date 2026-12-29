// In-memory only. No database URL, service key, linked CLI or network client.
const { PGlite } = require("@electric-sql/pglite");
const { pgcrypto } = require("@electric-sql/pglite/contrib/pgcrypto");
const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname,"../..");
const read = name => fs.readFileSync(path.join(root,name),"utf8");
async function testReplay() {
  const db = new PGlite({ extensions: {pgcrypto,pg_trgm} });
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage; create schema extensions;
create extension pgcrypto with schema extensions;
create extension pg_trgm with schema extensions;
set search_path=public,extensions;
create table auth.users(id uuid primary key, email text,raw_user_meta_data jsonb, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.user_id',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_user::text$$;
grant usage on schema auth to authenticated,anon;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,anon;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key,bucket_id text,name text,owner uuid);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
      create temporary table test_environment(name text primary key);
      insert into test_environment values ('hooma-memory-only');
    `);
    const list = folder => fs.readdirSync(path.join(root,folder)).filter(x=>x.endsWith(".sql")).sort();
    const migrations = list("supabase/migrations");
    for (const file of migrations) {
      try { await db.exec(read("supabase/migrations/" + file)); }
      catch (e) { throw new Error(file + ": " + e.message); }
    }
    console.log(migrations.length, "base migrations loaded");
    await db.exec(read("tests/payments/prior-delivery.sql.fixture"));
    console.log("BOG replay and prior delivery passed");
  } finally { await db.close(); }
}
testReplay().catch(error => {
  console.error(error.message, error.where || "");
  process.exitCode = 1;
});
