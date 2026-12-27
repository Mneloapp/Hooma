-- Bound the authenticated backlog RPC only; do not change the global timeout.
create or replace function public.manage_catalog_drafts_v1(operation text, after_item uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp set statement_timeout='25s' as $$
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
      order by i.id limit 25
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
    'next',case when scanned=25 then cursor_id else null end);
end;
$$;
revoke all on function public.manage_catalog_drafts_v1(text,uuid) from public,anon,service_role;
grant execute on function public.manage_catalog_drafts_v1(text,uuid) to authenticated;
notify pgrst, 'reload schema';
