-- Only the signature-verifying server handler inserts these rows.
-- No raw callback, signature, customer details or payment instrument data.
create table public.bog_verified_callbacks (
  body_hash text primary key check (body_hash ~ '^[0-9a-f]{64}$'),
  bank_id text not null check (length(bank_id) between 1 and 128),
  external_id uuid,
  signed_status text check (length(signed_status) between 1 and 48),
  event_at timestamptz,
  received_at timestamptz not null default now(),
  tries integer not null default 0 check (tries between 0 and 8),
  retry_at timestamptz default (now() + interval '2 minutes'),
  finished_at timestamptz,
  failure text check (failure in ('receipt','database','delivery','mismatch','review'))
);
alter table public.bog_verified_callbacks enable row level security;
revoke all on public.bog_verified_callbacks from public, anon, authenticated, service_role;
grant select, insert, update(tries,retry_at,finished_at,failure) on public.bog_verified_callbacks to service_role;
create index bog_verified_due on public.bog_verified_callbacks(retry_at) where finished_at is null;
create index bog_verified_bank on public.bog_verified_callbacks(bank_id);

-- Diagnostic observations are never input to payment settlement.
create table public.bog_receipt_checks (
  attempt_id uuid primary key references public.payment_attempts(id),
  outcome text not null check (outcome in ('pending','missing','rejected','mismatch','unavailable')),
  checked_at timestamptz not null default now()
);
alter table public.bog_receipt_checks enable row level security;
revoke all on public.bog_receipt_checks from public, anon, authenticated, service_role;
grant select, insert, update on public.bog_receipt_checks to service_role;
create index bog_checks_timing on public.bog_receipt_checks(checked_at);

create function public.bog_due_receipts_v1()
returns table(attempt_id uuid, bank_id text, amount numeric)
language sql stable security invoker set search_path = pg_catalog as $$
  select a.id, a.provider_payment_id::text, a.amount::numeric
  from public.payment_attempts a
  join public.orders o on o.id=a.order_id
  left join public.bog_receipt_checks c on c.attempt_id=a.id
  where a.provider='bog' and a.status in ('created','pending')
    and a.provider_payment_id is not null and o.test_mode is false
    and o.payment_status='unpaid' and o.fulfillment_status='order_received'
    and a.created_at between now()-interval '24 hours' and now()-interval '3 minutes'
    and (c.attempt_id is null or (c.outcome in ('pending','unavailable')
      and c.checked_at < now() - case when a.created_at > now()-interval '1 hour'
        then interval '10 minutes' else interval '3 hours' end))
  order by c.checked_at nulls first, a.created_at limit 5;
$$;
revoke all on function public.bog_due_receipts_v1() from public, anon, authenticated;
grant execute on function public.bog_due_receipts_v1() to service_role;
