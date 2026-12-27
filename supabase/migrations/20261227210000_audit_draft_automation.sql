-- Delegated draft preparation. No worker receives a publication capability.
create table public.catalog_draft_automation (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null,
  authorized_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.catalog_draft_automation enable row level security;
revoke all on public.catalog_draft_automation from public, anon, authenticated, service_role;

create index if not exists catalog_ready_drafts_by_id
  on public.catalog_product_audit_items(id) where status='ready' and review_visible;

create function public.prepare_audited_draft_v1(item_key uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  authorizer uuid;
  target uuid;
  p public.products%rowtype;
  i public.catalog_product_audit_items%rowtype;
  v public.product_variants%rowtype;
  s jsonb;
  applied jsonb;
  rebased boolean;
  details jsonb;
begin
  select a.authorized_by into authorizer from public.catalog_draft_automation a
    join public.profiles pr on pr.id=a.authorized_by
    where a.enabled and pr.is_active and pr.role in ('owner','admin')
    for share of a, pr;
  if authorizer is null then return false; end if;

  select product_id into target from public.catalog_product_audit_items where id=item_key;
  perform 1 from public.catalog_product_audit_jobs j where j.id in
    (select job_id from public.catalog_product_audit_items where product_id=target)
    order by j.id for update;
  select * into p from public.products where id=target and status='draft'
    and catalog_audit_applied_at is null and catalog_audit_applied_item_id is null
    and catalog_audit_attempted_item_id=item_key and catalog_audit_completed_item_id=item_key
    and catalog_audit_completed_at is not null for update;
  if not found then return false; end if;
  select * into i from public.catalog_product_audit_items where id=item_key and product_id=target
    and status='ready' and review_visible and processed_at is not null and reviewed_by is null
    and error_message is null for update;
  if not found then return false; end if;
  s := i.current_snapshot;
  select * into v from public.product_variants where product_id=target and is_active
    and id=(s->>'variant_id')::uuid and updated_at=(s->>'variant_updated_at')::timestamptz for update;
  if not found or p.updated_at is null or s->>'product_updated_at' is null
    or coalesce(v.product_dimensions_cm,'{}'::jsonb) not in ('{}'::jsonb,'null'::jsonb)
    or not exists (select 1 from public.catalog_product_audit_jobs j
      join public.profiles creator on creator.id=j.created_by and creator.is_active
      where j.id=i.job_id and creator.role in ('owner','admin','catalog_manager'))
    or exists (select 1 from public.product_variants where product_id=target and is_active and id<>v.id)
    or char_length(trim(coalesce(i.suggestion->>'description_ka',''))) not between 10 and 800
    or char_length(trim(coalesce(i.suggestion->>'description_en',''))) not between 10 and 800
    or exists (select 1 from unnest(array['x','y','z']) axis
      where coalesce((i.suggestion->'dimensions_mm'->>axis)::numeric,0) not between 1 and 5000)
    or coalesce(jsonb_array_length(i.suggestion->'kept_image_urls'),0) not between 1 and 12
    or not coalesce((i.suggestion->'kept_image_urls') ? (i.suggestion->>'hero_image_url'),false)
  then return false; end if;

  -- Some historical audits predate a transition from Active to Draft.
  -- Revalidate every overwritten field under lock; never erase an edited long description.
  rebased := p.updated_at is distinct from (s->>'product_updated_at')::timestamptz;
  if rebased then
    if p.hooma_name is distinct from s->>'name_en' or p.name_ka is distinct from s->>'name_ka'
      or p.short_description is distinct from s->>'description_en'
      or p.short_description_ka is distinct from s->>'description_ka'
      or p.long_description is not null or p.long_description_ka is not null
      or p.hero_image is distinct from s->>'hero_image'
      or to_jsonb(p.gallery_images) is distinct from s->'gallery_images'
      or not exists (select 1 from public.product_sources where product_id=target and source_url=s->>'reference_url')
    then return false; end if;
    update public.catalog_product_audit_items
      set current_snapshot=jsonb_set(s,'{product_updated_at}',to_jsonb(p.updated_at)) where id=item_key;
  end if;

  -- Reuse the audited transaction, including media validation, counters and approximate labels.
  applied := public.apply_catalog_product_audit_item_v1(authorizer,item_key);
  if applied->>'product_id' is distinct from target::text or not exists (
    select 1 from public.products where id=target and status='draft' and catalog_audit_applied_item_id=item_key
      and catalog_audit_applied_at is not null
  ) or exists (select 1 from public.storefront_product_cards where product_id=target)
  then raise exception 'Draft invariant failed'; end if;

  details := jsonb_build_object('mode','automatic_draft','authorized_by',authorizer,
    'revalidated',rebased,'revision_at_application',p.updated_at,'published',false);
  update public.catalog_product_audit_items
    set current_snapshot=s, reviewed_by=null, reviewed_at=null,
        review_overrides=(review_overrides-'reviewed_by'-'reviewed_at') || details
    where id=item_key and status='applied' returning review_overrides into details;
  if not found then raise exception 'Missing applied audit item'; end if;
  update public.audit_log set metadata=metadata || jsonb_build_object(
      'mode','automatic_draft','previous',s,'review_overrides',details,'warnings',i.warnings,'published',false)
    where id=currval(pg_get_serial_sequence('public.audit_log','id'))
      and entity_type='product' and entity_id=target::text and action='catalog_product_audit_applied'
      and metadata->>'audit_item_id'=item_key::text and actor_id=authorizer;
  if not found then raise exception 'Missing draft application log'; end if;
  return true;
end;
$$;
revoke all on function public.prepare_audited_draft_v1(uuid) from public, anon, authenticated, service_role;

-- Run after the result recorder has updated its job counters. A bad suggestion
-- must not roll back a completed audit or cause a second paid request.
create function public.on_catalog_draft_ready_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform public.prepare_audited_draft_v1(new.id);
  return null;
exception when others then
  insert into public.audit_log(action,entity_type,entity_id,metadata)
    values ('catalog_draft_auto_apply_failed','product',new.product_id::text,
      jsonb_build_object('audit_item_id',new.id,'sqlstate',sqlstate));
  return null;
end;
$$;
revoke all on function public.on_catalog_draft_ready_v1() from public, anon, authenticated, service_role;
create constraint trigger catalog_draft_ready
after update on public.catalog_product_audit_items deferrable initially deferred
for each row when (new.status='ready' and old.status is distinct from 'ready')
execute function public.on_catalog_draft_ready_v1();

create function public.manage_catalog_drafts_v1(operation text, after_item uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid := auth.uid();
  is_enabled boolean;
  candidate uuid;
  cursor_id uuid;
  scanned int := 0;
  prepared int := 0;
begin
  if not exists(select 1 from public.profiles where id=actor and is_active and role in ('owner','admin'))
    then raise exception 'Active administrator required' using errcode='42501'; end if;
  if operation in ('enable','disable') then
    insert into public.catalog_draft_automation(enabled,authorized_by) values(operation='enable',actor)
      on conflict(singleton) do update set enabled=excluded.enabled,authorized_by=actor,updated_at=now();
    insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
      values(actor,'catalog_draft_automation_changed','catalog','drafts',jsonb_build_object('enabled',operation='enable'));
  elsif operation not in ('status','batch') or operation is null then
    raise exception 'Invalid draft operation';
  end if;
  select exists(select 1 from public.catalog_draft_automation a join public.profiles pr
    on pr.id=a.authorized_by where a.enabled and pr.is_active and pr.role in ('owner','admin')) into is_enabled;
  if operation='batch' and is_enabled then
    if not pg_try_advisory_xact_lock(83724957) then raise exception 'Draft batch in progress'; end if;
    for candidate in select i.id from public.catalog_product_audit_items i
      join public.products p on p.id=i.product_id and p.catalog_audit_completed_item_id=i.id
      where i.status='ready' and i.review_visible and p.status='draft' and p.catalog_audit_applied_at is null
        and (after_item is null or i.id>after_item)
      order by i.id limit 50
    loop
      scanned:=scanned+1;
      cursor_id:=candidate;
      begin
        if public.prepare_audited_draft_v1(candidate) then prepared:=prepared+1; end if;
      exception when others then
        insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
          values(actor,'catalog_draft_auto_apply_failed','audit_item',candidate::text,jsonb_build_object('sqlstate',sqlstate));
      end;
    end loop;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
      values(actor,'catalog_draft_batch','catalog','drafts',jsonb_build_object('scanned',scanned,'prepared',prepared));
  end if;
  return jsonb_build_object('enabled',is_enabled,'scanned',scanned,'prepared',prepared,
    'next',case when scanned=50 then cursor_id else null end);
end;
$$;
revoke all on function public.manage_catalog_drafts_v1(text,uuid) from public,anon,service_role;
grant execute on function public.manage_catalog_drafts_v1(text,uuid) to authenticated;
