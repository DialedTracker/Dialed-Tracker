// Supabase Edge Function: RevenueCat → Dialed backend.
// RevenueCat sends an event every time someone buys, renews, cancels or is refunded
// (App Store, Google Play or Stripe). This records the money and creator commissions.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   REVENUECAT_WEBHOOK_AUTH  the exact Authorization value you set in RevenueCat's webhook settings
//   USD_TO_CAD               e.g. 1.38 (used only for non-CAD purchases; update monthly)
//   ALLOW_SANDBOX            "true" while testing with sandbox purchases
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const STORE: Record<string, string> = { APP_STORE: "app_store", MAC_APP_STORE: "app_store", PLAY_STORE: "play_store", STRIPE: "stripe" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const expected = Deno.env.get("REVENUECAT_WEBHOOK_AUTH");
  if (!expected || req.headers.get("authorization") !== expected) return new Response("Unauthorized", { status: 401 });

  let body: any;
  try { body = await req.json(); } catch { return new Response("Bad JSON", { status: 400 }); }
  const e = body?.event;
  if (!e?.id || !e?.type) return new Response("No event", { status: 400 });

  // Idempotency: RevenueCat retries; each event id is processed once.
  const { error: dup } = await db.from("webhook_events").insert({ id: e.id, provider: "revenuecat", type: e.type, payload: body });
  if (dup) {
    if (dup.code === "23505") return new Response("Already processed", { status: 200 });
    return new Response("DB error", { status: 500 });
  }

  try {
    await handle(e);
    await db.from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", e.id);
    return new Response("ok");
  } catch (err) {
    await db.from("webhook_events").update({ error: String(err) }).eq("id", e.id);
    // 200 so RevenueCat doesn't retry forever; failed events are listed in webhook_events for review.
    return new Response("Logged error", { status: 200 });
  }
});

async function handle(e: any) {
  if (e.type === "TEST") return;
  if (e.environment === "SANDBOX" && Deno.env.get("ALLOW_SANDBOX") !== "true") return;
  const store = STORE[e.store];
  if (!store) return; // promotional / other stores: no money moved
  const userId = UUID.test(e.app_user_id ?? "") ? e.app_user_id : (UUID.test(e.original_app_user_id ?? "") ? e.original_app_user_id : null);
  const iso = (ms?: number | null) => (ms ? new Date(ms).toISOString() : null);

  // 1) Subscription status
  const status =
    e.type === "EXPIRATION" ? "expired" :
    e.type === "BILLING_ISSUE" ? "billing_issue" :
    e.type === "CANCELLATION" && e.cancel_reason === "CUSTOMER_SUPPORT" ? "refunded" :
    e.type === "CANCELLATION" ? "cancelled" :
    e.period_type === "TRIAL" ? "trial" : "active";
  if (e.original_transaction_id && e.product_id &&
      ["INITIAL_PURCHASE", "RENEWAL", "CANCELLATION", "UNCANCELLATION", "EXPIRATION", "BILLING_ISSUE", "PRODUCT_CHANGE", "SUBSCRIPTION_EXTENDED", "REFUND_REVERSED"].includes(e.type)) {
    const { error } = await db.rpc("upsert_subscription", {
      p_user_id: userId, p_store: store, p_product_id: normProduct(e.product_id), p_original_transaction_id: e.original_transaction_id,
      p_status: status, p_started_at: iso(e.purchased_at_ms) ?? new Date().toISOString(), p_period_end: iso(e.expiration_at_ms),
      p_auto_renew: !(e.type === "CANCELLATION" || e.type === "EXPIRATION"),
    });
    if (error) throw error;
  }

  // 2) Money
  const priceLocal = Number(e.price_in_purchased_currency ?? 0);
  const priceUsd = Number(e.price ?? 0);
  const isPaid = (e.type === "INITIAL_PURCHASE" || e.type === "RENEWAL" || e.type === "NON_RENEWING_PURCHASE") && priceLocal > 0;
  const isRefund = e.type === "CANCELLATION" && e.cancel_reason === "CUSTOMER_SUPPORT" && priceLocal < 0;
  if (!isPaid && !isRefund) return;

  const currency = String(e.currency || "USD").toUpperCase();
  const fx = currency === "CAD" ? 1 : priceLocal !== 0 ? (priceUsd * Number(Deno.env.get("USD_TO_CAD") || "1.38")) / priceLocal : 1;
  const gross = Math.round(priceLocal * 100);
  const tax = Math.round(gross * Number(e.tax_percentage ?? 0));
  const fee = Math.round((gross - tax) * Number(e.commission_percentage ?? 0));
  const kind = isRefund ? "refund" : e.type === "RENEWAL" ? "renewal" : "purchase";

  const { error } = await db.rpc("record_transaction", {
    p_store_transaction_id: isRefund ? `refund:${e.transaction_id}` : e.transaction_id,
    p_original_transaction_id: e.original_transaction_id,
    p_user_id: userId, p_store: store, p_product_id: normProduct(e.product_id), p_kind: kind,
    p_occurred_at: iso(e.event_timestamp_ms ?? e.purchased_at_ms) ?? new Date().toISOString(),
    p_currency: currency, p_gross_cents: gross, p_tax_cents: tax, p_store_fee_cents: fee,
    p_fx_to_cad: Number(fx.toFixed(6)), p_refund_of_store_tx: isRefund ? e.transaction_id : null,
  });
  if (error) throw error;

  // 3) Refer a friend: the friend's first payment earns the referrer a free month
  if (isPaid && userId) await friendReward(userId);
}

async function friendReward(friendId: string) {
  const { data, error } = await db.rpc("record_friend_purchase", { p_friend: friendId });
  if (error) throw error;
  if (!data || data.action !== "grant") return;            // 'owed' is claimed in the app, 'capped' gets nothing
  const key = Deno.env.get("REVENUECAT_SECRET_KEY");
  if (!key) return;                                         // stays 'pending' so you can grant it by hand
  const r = await fetch(`https://api.revenuecat.com/v1/subscribers/${data.referrer}/entitlements/pro/promotional`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ duration: "monthly" }),
  });
  if (r.ok) await db.rpc("mark_friend_reward", { p_friend: friendId, p_status: "granted" });
}

// Store product ids can carry suffixes (Google: "dialed_monthly:monthly-base"); map to ours.
function normProduct(id: string) {
  const s = String(id).toLowerCase();
  return s.includes("year") || s.includes("annual") ? "dialed_yearly" : "dialed_monthly";
}
