# Payments with Razorpay (Plus membership)

Status: **implemented in test mode** (`server/modules/payments/`, migration `033_payments.sql`); real passes and prices still open (P1) · Part of [design docs](README.md) · Owner: TBD

> **As built (differs from the draft below):**
> - **Strategy pattern.** `sources.js` holds the confirmation strategies (`checkout`, `webhook`, `reconciliation`); each produces the same capture facts, and `settle.js` consumes them without knowing the source. `refund-policies.js` holds the refund strategies (`no-grant`, `revoke-grant`, `partial-review`) and the `unfulfilledCapture` decision for captures we can't grant.
> - **Atomicity.** Settlement and refund application each run in one transaction, locking rows in a fixed order (payment, refund, user). Status moves are compare-and-set against `states.js`. Razorpay is never called inside a transaction.
> - **Consistency.** The database enforces unique order, payment and refund ids, legal column combinations (a captured row names its payment; refunds never exceed `captured_paise`), and per-request refund keys.
> - **Currency by location (replaces P2).** India pays INR with 18% GST; every other country, and an unknown one, pays USD with no GST. The server decides from Vercel's `x-vercel-ip-country` (set at the edge from the connecting IP, so a VPN counts as where it exits; ignored off Vercel, where `DEV_COUNTRY` stands in). `GET /v1/payments/pricing` tells the page which to show; `POST /v1/payments/orders` charges in that currency whatever the browser sends, and returns 409 `PRICE_REGION_CHANGED` if the page showed the other one.
> - **Test and live keys.** Same variable names in every environment; Vercel holds test keys (`rzp_test_…`) for Development and Preview and live keys (`rzp_live_…`) for Production. `gateway.js` refuses a live key unless `VERCEL_ENV` is `production` (payments then answer 503 and the log says why), so no laptop or preview build can take real money. Each mode has its own webhook and secret.
> - **GST invoices (migration 034).** One invoice per captured payment, numbered `PREFIX/2026-27/0001` without gaps within each April–March financial year (a counter row advanced only in the transaction that writes the invoice). Issued right after the grant in its own transaction, so invoicing can never undo a paid pass; the daily sweep issues any missed (including payments made before invoicing was switched on). Seller details come from `INVOICE_*` settings and are copied into each invoice. INR: tax invoice, GST split CGST + SGST (buyer state not collected; place of supply = seller's state). USD: export invoice under the LUT, no GST. PDF from `GET /v1/payments/invoices/:id/pdf` (owner or admin), emailed as a link. Credit notes for refunds are not issued yet. Accountant CSV: `GET /v1/admin/payments/export.csv?from=&to=`, also the admin page's Payments tab.
> - **Refunds.** Admin `POST /v1/admin/payments/:id/refund` (idempotent on `requestId`); automatic full refund of amount or currency mismatches and of duplicate captures; dashboard refunds are recorded when their webhook arrives.
> - **Stuck payments.** `GET /v1/internal/payments/reconcile` (bearer `CRON_SECRET`) settles captures whose callback and webhook were lost, expires orders after 24 hours, and recovers refunds whose Razorpay reply was lost.
> - **Dates.** A pass runs from the day after current access ends (not the same day, as section 6.5 says) through `start + term - 1 day`, so back-to-back passes neither overlap nor leave a gap.
> - **Flow.** Standard Web Checkout (in-page modal), not Payment Links.

## 1. Purpose

Let a learner buy Plus with a card or UPI on DesignRounds, and have Plus turn on immediately and turn off on time. Today Plus is granted by hand from `/admin` (`users.plan` plus `users.plan_expires_at`), and the Plus page only collects early-access emails. This design replaces the manual step for paying learners and keeps the admin grant for comps, support, and corrections.

## 2. Goals and non-goals

Goals:

- Cards (credit and debit, domestic and international as enabled) and UPI, through Razorpay Checkout.
- Fixed-term Plus passes (for example one month, one year). Access is granted for the term, using the existing `plan_expires_at` date, so expiry needs no new logic.
- The server decides the price, the plan, and whether access is granted. The browser only reports what happened.
- A payment that succeeds but whose confirmation is lost (closed tab, network drop, slow webhook) still grants access.
- Refunds handled from the Razorpay dashboard or admin tooling, with the local record kept in step.

Non-goals for v1 (see section 10 for the path to them):

- Auto-renewing subscriptions, UPI AutoPay, and recurring card mandates.
- Storing card numbers, or saved cards. Card data never reaches our servers (Razorpay Checkout handles it).
- Our own tax invoicing beyond what Razorpay produces (see open questions).
- Coupons and team plans.

## 3. Product decisions needed before build

These are product calls, not engineering ones. The design works with any answer, but the numbers and copy depend on them.

| # | Question | Recommendation |
|---|---|---|
| P1 | Price and terms | Two passes: 1 month and 12 months, priced in INR, with the annual one discounted. Numbers TBD. |
| P2 | Currency | INR only for v1. The landing page already shows ₹, and `server/content/pricing.json` (USD, AI model costs) is unrelated to what the learner pays. |
| P3 | Renewal | v1 is one-time passes. The page says plainly that the pass ends and does not renew, and reminds the learner by email before it ends. |
| P4 | Refund policy | Decided: no refunds; all purchases are final. The only exception is a payment error (charged twice, or charged without Plus being activated), which is returned. Stated in the Terms page under Cancellations and refunds. |
| P5 | Trials | Keep the existing one-trial interviewer round for free accounts. No payment-based trial. |
| P6 | GST | Decided: GST-registered; we issue our own invoices (tax invoice for INR with CGST + SGST, export invoice for USD). Invoices carry the GSTIN but no SAC code. Prices are shown "+ GST" with the total and its breakup on the Plus page, as Indian SaaS sites do. Tax treatment to be rechecked before going live (see section 14). |

## 4. Architecture

```
Browser (Plus page)                      Server (server/modules/billing)                 Razorpay
───────────────────                      ─────────────────────────────────               ────────
1. "Buy Plus" → POST /v1/billing/orders ──► validate plan, create payments row (created)
                                         ──► POST /v1/orders (amount in paise) ─────────► order_id
                ◄── { keyId, orderId, amount, currency, prefill }
2. Checkout.js opens (cards / UPI / …) ───────────────────────────────────────────────► customer pays
3. handler(response) ─► POST /v1/billing/verify { order, payment, signature }
                                         ──► HMAC check, then grant (transaction)
                ◄── { plan: "plus", planExpiresAt }
4.                                                                                       webhook ──►
                                         POST /v1/billing/webhooks (raw body, signed)
                                         ──► verify signature, dedupe event, grant (same
                                             transaction; idempotent with step 3)
```

Modules and files:

- `server/modules/billing/razorpay.js`: thin client for the Razorpay REST API (create order, fetch payment, create refund). Uses `fetch`, a timeout, and the key ID and secret from env. Nothing else in the app calls Razorpay.
- `server/modules/billing/routes.js`: `POST /v1/billing/orders`, `POST /v1/billing/verify`, `POST /v1/billing/webhooks`, and `GET /v1/billing/payments` (the learner's own history).
- `server/modules/billing/grant.js`: the one place that turns a captured payment into membership. Both the verify path and the webhook call it.
- `server/modules/billing/plans.js`: the sellable passes (code, term months, amount in paise, label). The source of truth for price. The client shows what the server returns, not a copy.
- `src/pages/Plus.jsx` (and the Checkout button): loads `https://checkout.razorpay.com/v1/checkout.js` only on the Plus page, after the learner clicks Buy.

Mount order matters. The webhook route must receive the raw body, so it is mounted before the global `express.json()` at [server/app.js:80](/Users/sngupta/DesignRounds/server/app.js:80) (with `express.raw({ type: "application/json" })` on that route only).

## 5. Data model

New migration `server/migrations/033_payments.sql`:

```sql
create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  plan_code text not null,                 -- e.g. 'plus-1m', 'plus-12m'
  term_months integer not null check (term_months > 0),
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,         -- set when captured; unique blocks double grants
  status text not null check (status in ('created','captured','failed','refunded','partially_refunded')),
  method text,                             -- card | upi | netbanking | wallet ... (from Razorpay)
  granted_from date,                       -- the start of the term this payment added
  granted_until date,                      -- plan_expires_at after this grant
  created_at timestamptz not null default now(),
  captured_at timestamptz,
  updated_at timestamptz not null default now()
);
create index payments_user_idx on payments (user_id, created_at desc);

create table billing_events (               -- webhook dedupe
  id text primary key,                     -- Razorpay's X-Razorpay-Event-Id
  type text not null,
  received_at timestamptz not null default now()
);

alter table payments enable row level security;   -- same pattern as plus_waitlist / users
alter table billing_events enable row level security;
```

Notes:

- `razorpay_order_id` and `razorpay_payment_id` are unique. A payment can grant access at most once, however many times the verify call or the webhook arrives.
- We store no card or UPI details. `method` is for support and analytics only.
- The `users.plan` and `users.plan_expires_at` columns are unchanged. Plus is still decided by `isPlus()` in `server/modules/plans.js`.

## 6. Flows

### 6.1 Create order

1. Learner (signed in, onboarded) chooses a pass. `POST /v1/billing/orders { planCode }`.
2. Server looks up the pass in `billing/plans.js`. Rejects unknown codes.
3. Server creates a Razorpay order with `amount = amount_paise`, `currency = 'INR'`, `receipt = payments.id`, and `notes = { user_id, plan_code }`.
4. Server inserts `payments` with status `created` and the order id. Returns `{ keyId, orderId, amount, currency, name, prefill: { email, name } }`.

The amount never comes from the request body. Razorpay's minimum is ₹1 (100 paise).

Rate limit this endpoint per user (e.g. 5 orders per 10 minutes) so retries do not create a pile of unpaid orders. Expire `created` rows older than 24 hours in the maintenance job.

### 6.2 Checkout

The browser opens Checkout with `order_id`, `key`, and `prefill`. Methods shown are whatever is enabled in the Razorpay dashboard. For this product that is cards and UPI (UPI intent, UPI QR, UPI ID), plus netbanking and wallets if enabled. Checkout returns `razorpay_payment_id`, `razorpay_order_id`, and `razorpay_signature` to the handler.

### 6.3 Verify (client callback)

`POST /v1/billing/verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }`:

1. Check that the order belongs to the signed-in learner.
2. Compute `HMAC_SHA256(order_id + "|" + payment_id, KEY_SECRET)` and compare in constant time.
3. Fetch the payment from Razorpay and check `status = captured`, `amount` and `currency` match the order, and `order_id` matches.
4. Call `grantPlus(payment)`.

The client's success callback is not proof of payment on its own. Steps 2 and 3 are the proof.

### 6.4 Webhook (authoritative)

`POST /v1/billing/webhooks`:

1. Verify `X-Razorpay-Signature` as `HMAC_SHA256(raw body, WEBHOOK_SECRET)`. Reject otherwise. Use the raw bytes, not re-serialized JSON.
2. Insert `billing_events(id)`. On conflict, return 200 and stop (duplicate delivery).
3. Handle by type:
   - `payment.captured` or `order.paid`: `grantPlus(...)`.
   - `payment.failed`: mark the payment `failed` if it is still `created`.
   - `refund.processed`: mark `refunded` or `partially_refunded` and apply the refund rule (section 7.3).
4. Return 200 quickly. Razorpay retries on non-2xx, so only return non-2xx for transient errors we want retried.

Webhook ordering is not guaranteed. Every handler looks up the payment by order or payment id and works from current state. Nothing assumes "captured" arrives before "order.paid".

### 6.5 grantPlus (one transaction)

```
begin
  lock the payments row (select ... for update)
  if status already captured and granted_until set → return it (idempotent)
  start = max(today_utc, users.plan_expires_at if the user is Plus, else today_utc)
  until = start + term_months
  update users set plan = 'plus', plan_expires_at = until where id = user
  update payments set status = 'captured', razorpay_payment_id, method,
                      granted_from = start, granted_until = until, captured_at = now()
commit
```

Buying again while Plus extends from the current expiry, so a learner who renews early does not lose remaining days. Expiry dates are UTC dates to match `isPlus()`.

## 7. Failure and edge cases

| Case | Behaviour |
|---|---|
| Learner closes Checkout | Order stays `created`, expires after 24 h. No access change. |
| Payment fails | `payment.failed` marks it failed. Learner can start a new order. |
| Paid, but verify call lost | Webhook grants access. The Plus page polls `GET /v1/billing/payments` once after checkout and shows "Confirming your payment…" for up to a minute. |
| Verify and webhook both arrive | Row lock plus unique `razorpay_payment_id` make the second a no-op. |
| Webhook delayed or never arrives | Verify path covers the common case. A reconciliation job (daily) lists captured Razorpay payments since yesterday and grants any missing ones. |
| Amount or currency mismatch | Refuse to grant, log for review, show support contact. Never silently grant. |
| Refund | Refunded in full: revoke by setting `plan_expires_at` to the day before `granted_from` only if it ends the grant. Partial: no change, flag for review. Decision in P4. |
| Expired pass | Access ends by date, as today. Email reminder 7 days and 1 day before expiry (uses existing mail module). |
| Admin grant overlaps a purchase | Both use `max(...)` logic, so the later date wins. Admin grants still do not create `payments` rows. |
| Double-click on Buy | Client disables the button while the order is created. Server reuses an open `created` order for the same user and pass within 10 minutes. |

## 8. Security and compliance

- **Secrets** (env only, never in the repo or logs): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. The key ID is public and may be sent to the browser; the secret never is. Test keys (`rzp_test_…`) in development, live keys only in production env.
- **Card data** never touches our servers or logs. Checkout is the PCI boundary. We store only Razorpay ids, amount, status, and method.
- **Amounts and plans** are computed on the server from `billing/plans.js`. The client cannot choose a price.
- **Signature checks** are mandatory on both the verify path and the webhook, using constant-time comparison.
- **Authorization**: create-order, verify, and history require a signed-in user; a learner can read only their own payments.
- **Logs**: log payment ids and order ids, never signatures, secrets, or full webhook bodies. Email addresses are not sent to analytics with payment events.
- **Privacy and terms**: update the Privacy page (payment processor, data shared with Razorpay), and the Terms page (pass length, no auto-renewal, refund policy P4) before launch.
- **Account activation**: live payments need a Razorpay business account activated with KYC. Until then, test mode only.
- **RBI / e-mandate rules** apply to recurring card and UPI AutoPay payments. They are out of scope for v1 (section 10), which is one-time only.

## 9. UI changes

- `src/pages/Plus.jsx`: replace the early-access-only block with a pass picker (prices from the server's plan list), a Buy button, and a confirmation state. Keep the waitlist for users who are not ready to buy, or remove it once paid access is live (decision at launch).
- `src/pages/Landing.jsx` (line ~444): change "Plus / launching soon" to the price once P1 is decided.
- Account menu / Profile: show current plan, expiry date, and payment history (`GET /v1/billing/payments`), with the latest receipt link from Razorpay.
- Checkout must state, before paying: amount, pass length, that it does not renew, and the refund policy.

## 10. Path to recurring billing (later)

Razorpay Subscriptions supports UPI AutoPay and recurring cards through mandates. Adding it means:

1. A `subscriptions` table keyed to the Razorpay subscription id, with `status` mirrored from webhooks (`subscription.activated`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`).
2. `grantPlus` reused on `subscription.charged`, with the same idempotency rule.
3. Cancellation from the account page, and a grace period before downgrade on `halted`.
4. Mandate consent copy and the RBI-required pre-debit notification flow.

v1 keeps `payments` and `grantPlus` so this is an addition, not a rewrite.

## 11. Testing

- Unit: signature verification (order and webhook) using known vectors; amount and currency checks; `grantPlus` extension rules (early renewal, expired renewal, admin overlap); idempotency when verify and webhook race.
- Integration against Razorpay test mode: create order, pay with a test card and with a test UPI ID (success and failure), verify, webhook delivery, duplicate webhook, refund.
- Webhooks locally via a tunnel to the API port (`/api/v1/billing/webhooks`).
- Manual checklist before launch: browser back-button during Checkout, network loss after pay, double-click Buy, expired pass, refund.
- Add a `billing` smoke test to `scripts/smoke.js` (create order returns an order id in test mode; never runs in production).

## 12. Rollout

1. Merge migration and server module behind `BILLING_ENABLED` (default off).
2. Test mode end to end in development and preview.
3. Activate the Razorpay account; enable live keys in production with the flag off.
4. Turn the flag on for a small invited group (existing waitlist), then open to everyone.
5. Monitor: failed-payment rate, verify-vs-webhook mismatches, reconciliation corrections.

## 13. Open questions

1. Prices and pass lengths (P1).
2. ~~Refund policy text (P4).~~ Decided.
3. ~~GST registration and invoice format (P6).~~ Decided; recheck before launch (section 14).
4. Whether the waitlist stays after paid launch.
5. Who in the team can issue refunds and comps, and how admin grants are recorded.

## 14. Before going live in production

Do all of these before switching to live payments. None are done yet (as of 2 January 2027).

- [ ] **Keys in Vercel production are live keys, or empty.** Never test keys in production, and never live keys anywhere else. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` for Production only.
- [ ] **Rotate every key that was pasted in chat**, test and live, in the Razorpay dashboard, then update Vercel.
- [ ] **Invoice settings in Vercel:** `INVOICE_SELLER_NAME`, `INVOICE_GSTIN`, `INVOICE_ADDRESS`, `INVOICE_STATE` (required), plus `INVOICE_LUT`, `INVOICE_PREFIX`, `INVOICE_CONTACT_EMAIL`. Invoicing stays off until the four required ones are set.
- [ ] **Recheck the tax treatment:** CGST + SGST on every INR invoice (the buyer's state isn't collected), export invoices under the LUT for USD, and no SAC code on the invoice.
- [ ] **Live webhook** pointing at the production URL, with its own secret.
- [ ] **Email set up in production** (SMTP or Resend), so invoice and plan-ending emails go out.
- [ ] **Contact page:** decide whether to add a business address and phone number (Razorpay's site review may ask).
- [ ] **One real low-value purchase** end to end in production: payment, access, invoice PDF, Orders list.

