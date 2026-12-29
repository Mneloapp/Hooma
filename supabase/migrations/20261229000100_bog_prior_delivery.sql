-- Owner-reported physical delivery and payment are independent facts.
-- No payment or printer writes. The bank callback remains the only way to pay.
create or replace function public.record_bog_prior_delivery_v1(
  actor_profile_id uuid, requested_order_id uuid, requested_tracking text,
  delivered_on date, evidence_reference text, finalize boolean
) returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  o public.orders%rowtype;
  a public.payment_attempts%rowtype;
  evidence public.order_events%rowtype;
  evidence_key text := 'order:' || requested_order_id::text || ':prior_delivery';
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  if not exists (select 1 from public.profiles where id = actor_profile_id
    and is_active is true and role = 'owner') then raise exception 'DELIVERY_FORBIDDEN'; end if;

  select * into o from public.orders where id = requested_order_id for update;
  if o.id is null or o.test_mode is not false or o.tracking_code is null
     or o.tracking_code is distinct from requested_tracking or finalize is null
  then raise exception 'DELIVERY_CONFLICT'; end if;
  select * into evidence from public.order_events
    where order_id = o.id and event_key = evidence_key and event_type = 'prior_delivery_reported';
  if evidence.id is not null and finalize and o.fulfillment_status = 'delivered'
    then return 'already_delivered'; end if;
  if o.fulfillment_status is distinct from 'order_received'
    or not exists(select 1 from public.order_items where order_id = o.id)
    or exists(select 1 from public.order_items i join public.print_jobs j on j.order_item_id=i.id where i.order_id=o.id)
    or exists(select 1 from public.delivery_handoffs where order_id=o.id)
    or exists(select 1 from public.order_cancellation_refunds where order_id=o.id)
    or exists(select 1 from public.custom_quote_requests where order_id=o.id)
    or (select count(*) from public.payment_attempts where order_id=o.id) <> 1
  then raise exception 'DELIVERY_CONFLICT'; end if;

  select * into a from public.payment_attempts where order_id=o.id and provider='bog' for update;
  if a.id is null or a.currency is distinct from 'GEL' or a.amount is distinct from o.total
    or o.total <= 0 or a.provider_payment_id is null
    or not exists(select 1 from public.payment_provider_events e
      where e.payment_attempt_id=a.id and e.provider='bog' and e.provider_payment_id=a.provider_payment_id
      and e.external_order_id=a.id::text and e.receipt_verified and not e.signature_verified
      and e.provider_status='completed' and e.processing_status='manual_review'
      and e.failure_reason='SIGNED_CALLBACK_MISSING_COMPLETED')
    or exists(select 1 from public.payment_provider_events e where e.payment_attempt_id=a.id
      and (e.provider_status like 'refund%' or (e.processing_status='manual_review'
      and e.failure_reason is distinct from 'SIGNED_CALLBACK_MISSING_COMPLETED')))
  then raise exception 'DELIVERY_REVIEW_REQUIRED'; end if;

  if not finalize then
    if evidence.id is not null then
      if evidence.details->>'delivered_on' = delivered_on::text and evidence.details->>'reference' = trim(evidence_reference)
        then return 'recorded'; end if;
      raise exception 'DELIVERY_CONFLICT';
    end if;
    if delivered_on is null or delivered_on not between (o.created_at at time zone 'Asia/Tbilisi')::date and today
      or length(trim(coalesce(evidence_reference,''))) not between 8 and 140
      or o.payment_status not in ('review_required','paid') or a.status is distinct from o.payment_status
    then raise exception 'DELIVERY_CONFLICT'; end if;
    insert into public.order_events(order_id,event_key,event_type,customer_label_en,customer_label_ka,
      is_customer_visible,created_by,details)
    values(o.id,evidence_key,'prior_delivery_reported','Prior delivery reported','ჩაბარება აღრიცხულია',
      false,actor_profile_id,jsonb_build_object('delivered_on',delivered_on,
      'reference',trim(evidence_reference),'attempt_id',a.id,'bank_id',a.provider_payment_id));
    insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
      values(actor_profile_id,'owner_reported_prior_delivery','order',o.id::text,
        jsonb_build_object('delivered_on',delivered_on,'event_key',evidence_key,'attempt_id',a.id));
    return 'recorded';
  end if;

  if evidence.id is null or evidence.details->>'attempt_id' is distinct from a.id::text
    or evidence.details->>'bank_id' is distinct from a.provider_payment_id
    or o.payment_status is distinct from 'paid' or a.status is distinct from 'paid'
    or a.signature_verified is not true
    or not exists(select 1 from public.payment_provider_events e
      where e.payment_attempt_id=a.id and e.provider='bog' and e.provider_payment_id=a.provider_payment_id
      and e.external_order_id=a.id::text and e.signature_verified and e.receipt_verified
      and e.provider_status='completed' and e.processing_status='applied' and e.failure_reason is null)
    or not exists(select 1 from public.order_events where order_id=o.id and event_type='payment_confirmed'
      and event_key='payment:bog:'||a.provider_payment_id||':paid')
  then raise exception 'SIGNED_PAYMENT_REQUIRED'; end if;

  update public.orders set fulfillment_status='delivered',status='delivered',updated_at=now() where id=o.id;
  insert into public.order_events(order_id,event_key,event_type,customer_label_en,customer_label_ka,
    details,is_customer_visible,created_by)
    values(o.id,'order:'||o.id::text||':delivered','delivered','Delivered','შეკვეთა მიწოდებულია',
      jsonb_build_object('delivered_on',evidence.details->>'delivered_on'),true,actor_profile_id);
  insert into public.audit_log(actor_id,action,entity_type,entity_id,metadata)
    values(actor_profile_id,'owner_finalized_prior_delivery','order',o.id::text,
      jsonb_build_object('evidence_event',evidence.id,'attempt_id',a.id,'delivered_on',evidence.details->>'delivered_on'));
  return 'delivered';
end $$;
revoke all on function public.record_bog_prior_delivery_v1(uuid,uuid,text,date,text,boolean) from public,anon,authenticated;
grant execute on function public.record_bog_prior_delivery_v1(uuid,uuid,text,date,text,boolean) to service_role;

-- The normal production RPC locks the same order. Any intermediate job
-- inserts in that transaction roll back when this guard rejects the move.
create or replace function public.guard_prior_delivery_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare oid uuid;
begin
  if tg_table_name='notifications' then oid := new.order_id; else oid := new.id; end if;
  if exists(select 1 from public.order_events where order_id=oid
    and event_key='order:'||oid::text||':prior_delivery' and event_type='prior_delivery_reported') then
    if tg_table_name='notifications' then return null; end if;
    raise exception 'PRIOR_DELIVERY_RECORDED';
  end if;
  return new;
end $$;
revoke all on function public.guard_prior_delivery_v1() from public,anon,authenticated;
create trigger prevent_prior_delivery_production before update of fulfillment_status on public.orders
  for each row when (new.fulfillment_status in ('production_queued','in_production')
    and old.fulfillment_status is distinct from new.fulfillment_status)
  execute function public.guard_prior_delivery_v1();
create trigger skip_prior_delivery_production_notice before insert on public.notifications
  for each row when (new.notification_type='operator_order_paid')
  execute function public.guard_prior_delivery_v1();
