-- GST invoices for captured payments (docs/design/payments-razorpay.md).
--
-- One invoice per captured payment, numbered without gaps within each Indian financial
-- year (April to March), as GST requires. The number comes from invoice_counters, which
-- is only advanced inside the transaction that writes the invoice, so a rolled-back
-- invoice never consumes a number.
--
-- An invoice is a legal record: once written it is never edited. Seller, buyer and the
-- line are stored as they were on the day of issue, so changing the business settings
-- later does not rewrite old invoices.

create table invoice_counters (
  financial_year text primary key check (financial_year ~ '^[0-9]{4}-[0-9]{2}$'),
  last_number integer not null check (last_number >= 0)
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references payments (id),
  user_id uuid not null references users (id),
  number text not null unique,
  financial_year text not null references invoice_counters (financial_year),
  sequence integer not null check (sequence > 0),
  kind text not null check (kind in ('tax_invoice', 'export_invoice')),
  issued_on date not null,
  currency text not null check (currency in ('INR', 'USD')),
  taxable_minor integer not null check (taxable_minor > 0),
  cgst_minor integer not null default 0 check (cgst_minor >= 0),
  sgst_minor integer not null default 0 check (sgst_minor >= 0),
  igst_minor integer not null default 0 check (igst_minor >= 0),
  total_minor integer not null check (total_minor = taxable_minor + cgst_minor + sgst_minor + igst_minor),
  seller jsonb not null,
  buyer jsonb not null,
  line jsonb not null,
  created_at timestamptz not null default now(),
  unique (financial_year, sequence),
  -- An export (USD) invoice carries no GST; a domestic one splits it.
  check (kind = 'tax_invoice' or (cgst_minor = 0 and sgst_minor = 0 and igst_minor = 0))
);

create index invoices_user_idx on invoices (user_id, issued_on desc);

alter table invoice_counters enable row level security;
alter table invoices enable row level security;
