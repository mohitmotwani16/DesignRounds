-- Razorpay payments. One row per order: created when the order is opened, settled once
-- Razorpay confirms the capture (which grants Plus), then refunded as refunds are processed.
-- The database enforces what it can (uniqueness, legal combinations of columns, bounds);
-- the state machine in server/modules/payments/states.js enforces the moves between states.
create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  plan_code text not null,
  term_months integer not null check (term_months > 0),
  -- Amounts are in the currency's smallest unit: paise for INR, cents for USD.
  -- amount_minor is what the learner pays, tax included; tax_minor is the GST part of it.
  amount_minor integer not null check (amount_minor >= 100),
  tax_minor integer not null default 0 check (tax_minor >= 0 and tax_minor < amount_minor),
  currency text not null default 'INR' check (currency in ('INR', 'USD')),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in (
    'created', 'failed', 'expired', 'captured', 'needs_review', 'partially_refunded', 'refunded'
  )),
  -- What Razorpay actually captured. Normally equal to amount_minor; a mismatch is refunded in full.
  captured_minor integer check (captured_minor > 0),
  refunded_minor integer not null default 0 check (refunded_minor >= 0 and refunded_minor <= coalesce(captured_minor, amount_minor)),
  method text,
  granted_from date,
  granted_until date,
  review_note text,
  created_at timestamptz not null default now(),
  captured_at timestamptz,
  updated_at timestamptz not null default now(),
  -- A captured payment always names the Razorpay payment it came from.
  check (status not in ('captured', 'partially_refunded', 'refunded') or razorpay_payment_id is not null),
  -- A grant has both ends or neither.
  check ((granted_from is null) = (granted_until is null)),
  check (granted_until is null or granted_until > granted_from)
);
create index payments_user_idx on payments (user_id, created_at desc);
create index payments_open_idx on payments (created_at) where status = 'created';

-- Refunds requested against a payment. request_id is the caller's key: a repeated request
-- (double click, retry) finds the same row instead of refunding twice. razorpay_payment_id
-- is the payment actually refunded, which may be a duplicate capture on the same order.
create table refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments(id),
  request_id text not null check (length(request_id) between 8 and 80),
  razorpay_payment_id text not null,
  amount_minor integer not null check (amount_minor > 0),
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'pending', 'processed', 'failed')),
  razorpay_refund_id text unique,
  failure_note text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (payment_id, request_id)
);
create index refunds_open_idx on refunds (created_at) where status in ('requested', 'pending');

-- Webhook events already applied, keyed by Razorpay's event id. Written in the same
-- transaction as the change it describes, so a retried delivery is a no-op and a failed
-- delivery leaves no trace.
create table payment_events (
  id text primary key,
  type text not null,
  payment_id uuid references payments(id),
  received_at timestamptz not null default now()
);

alter table payments enable row level security;
alter table refunds enable row level security;
alter table payment_events enable row level security;
