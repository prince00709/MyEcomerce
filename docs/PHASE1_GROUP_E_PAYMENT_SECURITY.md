# Phase 1 — Group E: Payment Callback & Webhook Security (Task 1.7)

- **Workspace:** `C:\xampp8.2\htdocs\ecommerceNext`
- **Date:** 2 January 2027
- **Additive Migration:** `database/migrations/2027_01_02_000002_create_payment_webhook_events_table.php` (applied ONLY on `db_ecommerce_test`; live `db_ecommerce` untouched)

## 1. Architecture & Security Controls

### Initiation Binding & Strict Verification (`app/Services/PaymentGatewayService.php`)
- **Initiation Metadata Binding:** `initiate()` stores `{ gateway, transaction_id, expected_amount, expected_currency, initiated_at }` in the unpaid order's `payment_details.initiation` JSON snapshot.
- **Strict Amount & Currency Validation:** Replaced the legacy permissive `amountMatches()` (which previously returned `true` on `null`/empty amounts) with `amountAndCurrencyMatch()` requiring numeric positive amount within `<= 0.01` tolerance and exact uppercase currency match (supporting Nagad's `050` → `BDT`).
- **Gateway-to-Order Ownership Enforcement:** `resolveAndValidateOrder()` verifies the `CombinedOrder` exists, has orders, and that every order's `payment_type` matches the incoming `$gateway`.
- **Anti-Cancellation DoS Protection:** Unverified callbacks, forged signatures, and anonymous browser `?outcome=cancel` query strings **never** cancel or release stock for a pending order. Only server-verified failure/expiration/cancellation events or callbacks matching the order's initiated transaction reference may transition an order to `failed`/`cancelled`.

### Webhook Idempotency & Replay Protection (`payment_webhook_events`)
- Model: `App\Models\PaymentWebhookEvent` backed by `payment_webhook_events` with composite unique index `UNIQUE(provider, event_id)`.
- Verified events are claimed inside `DB::transaction()` with `lockForUpdate()` on both `orders` and `payment_webhook_events`.
- Duplicate deliveries for the same `(provider, event_id, combined_order_id)` return `200 OK` (`duplicate: true`) without re-executing `markCombinedOrderPaid()` or stock/cart mutations.
- Cross-order replays (same `provider + event_id` targeting a different `combined_order_id`) are rejected with HTTP `409 Conflict` and logged.
- Rejected/unverified events are logged under non-colliding `rejected:<hash>` keys so forged traffic can never poison a legitimate provider event ID.
- Sensitive fields (`store_passwd`, `app_secret`, `client_secret`, `access_token`, `id_token`, etc.) are redacted via `sanitizePayload()` before persistence.

## 2. Provider-by-Provider Verification Status

| Provider | Verification Protocol Implemented | Required Config / Env Keys | External Live Sandbox Verification |
|---|---|---|---|
| **SSLCommerz** | Official `verify_sign` / `verify_key` MD5 hash check (`md5(store_passwd)` + sorted fields) + server-to-server `validationserverAPI.php` check + `tran_id`, `value_b`, amount & currency checks | `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD` | Mocked via `Http::fake()` in PHPUnit; live credentials not invoked |
| **bKash** | Server-to-server `checkout/token/grant` + `checkout/execute` + delayed fallback `checkout/payment/status` (`statusCode=2062`) + `merchantInvoiceNumber`, `paymentID`, `currency=BDT` & exact amount checks | `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD` | Mocked via `Http::fake()` in PHPUnit; live credentials not invoked |
| **Nagad** | RSA-SHA256 response signature check on `initialize` (`NAGAD_PG_PUBLIC_KEY`) + server-to-server `api/dfs/verify/payment/{ref}` + `merchantId`, `orderId`, `additionalMerchantInfo.tnx_id`, `currencyCode=050`, amount & verified `Aborted`/`Failed` handling | `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_PRIVATE_KEY`, `NAGAD_PG_PUBLIC_KEY` | Mocked via `Http::fake()` in PHPUnit; live credentials not invoked |
| **Stripe** | Official `Stripe-Signature` HMAC-SHA256 (`t=...,v1=...`, 300s replay window, constant-time `hash_equals`) on `/api/v1/payments/webhook/stripe` + server-to-server `GET /v1/checkout/sessions/{id}` on return + `mode=payment`, `payment_status=paid`, `client_reference_id`, amount & currency checks | `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET` | Mocked via `Http::fake()` & real HMAC in PHPUnit; live Stripe dashboard not invoked |
| **PayPal** | Official `POST /v1/notifications/verify-webhook-signature` (with HTTPS `*.paypal.com` cert URL guard) on `/api/v1/payments/webhook/paypal` + `/v2/checkout/orders/{id}/capture` with `ORDER_ALREADY_CAPTURED` fallback to `GET /v2/checkout/orders/{id}` + `reference_id`/`custom_id`, amount & currency checks | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` | Mocked via `Http::fake()` in PHPUnit; live PayPal sandbox not invoked |

## 3. Routes Preserved & Added
- Preserved: `GET|POST /api/v1/payments/callback/{gateway}` (`PaymentCallbackController::handle` — automatically delegates IPN / `Stripe-Signature` / `PAYPAL-TRANSMISSION-SIG` server callbacks to `webhook()`).
- Added: `POST /api/v1/payments/webhook/{gateway}` (`PaymentCallbackController::webhook`, throttled `120,1`).
