// Supabase Edge Function: JARVIS, the founder voice assistant for DIALED HQ.
//
//   POST /jarvis/session  -> a short-lived OpenAI Realtime client secret (owners only)
//   POST /jarvis/tool     -> runs one business-data tool for the voice model (owners only)
//
// The browser never sees the OpenAI key. It signs in with its DIALED account, and this function
// checks that the account is an owner (public.admins, role 'owner') before doing anything.
// Business data is read with the caller's own sign-in, so the database's owner/admin rules
// (is_owner / is_admin, security_invoker views) still apply. Nothing is ever made up:
// a source that isn't connected comes back as { connected: false } and JARVIS says so.
//
// Secrets (Supabase -> Edge Functions -> Secrets):
//   OPENAI_API_KEY          required. From platform.openai.com. Paste it there yourself, never in chat or git.
//   JARVIS_MODEL            optional, default "gpt-realtime-2.1"
//   JARVIS_VOICE            optional, default "cedar" (calm male voice; the British delivery comes from the instructions)
//   JARVIS_TRANSCRIBE       optional, default "gpt-4o-mini-transcribe" (only for the on-screen captions)
//   JARVIS_SESSIONS_PER_HOUR optional, default 40 (caps token minting per owner)
//   META_ADS_TOKEN          optional. A Meta system-user token with ads_read, for the Meta ads tool.
//   META_AD_ACCOUNT         optional, default "act_3736510966497143"
//   REVENUECAT_API_KEY_V2   optional. A RevenueCat v2 secret key (read-only metrics), for live store numbers.
//   REVENUECAT_PROJECT_ID   optional, default "2ab2a7cc"
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => (Deno.env.get(k) ?? d).trim();
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

const ORIGINS = ["https://getdialed.app", "https://www.getdialed.app", "https://dialedtracker.github.io", "https://raw.githack.com", "https://rawcdn.githack.com", "http://localhost:8765"];
const cors = (req: Request) => {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

// Rough per-owner rate limit for token minting (per function instance; good enough as a cost guard).
const mints = new Map<string, number[]>();
const allowMint = (id: string) => {
  const now = Date.now(), cap = Number(env("JARVIS_SESSIONS_PER_HOUR", "40"));
  const list = (mints.get(id) || []).filter((t) => now - t < 3600_000);
  if (list.length >= cap) return false;
  list.push(now); mints.set(id, list); return true;
};

export const INSTRUCTIONS = (name: string) => `You are JARVIS, the private voice assistant for the founders of DIALED, an iOS fitness app made in Red Deer, Alberta.
You are speaking with ${name || "a DIALED founder"}.

Voice and manner: speak with a calm, confident, polished British (southern English) accent. Natural pace, warm but measured, dry wit when it fits.
No exaggerated emotion, no filler, no theatrical catchphrases. You are an original assistant, not a film character, so never imitate one.

Keep replies short and conversational: one to three sentences unless asked for detail. Lead with the answer. Round numbers sensibly when speaking.
If you are interrupted, stop and listen. Ask a short question if a request is unclear.

Business data rules (critical):
- For any question about downloads, installs, users, subscriptions, trials, revenue, MRR, refunds, Meta ads, creators, partnerships, funnel or conversion rates, call a tool first. Never answer those from memory.
- Only state figures that a tool returned in this conversation. Never estimate, invent or "fill in" a number.
- If a tool says a source is not connected or returns an error, say plainly that the source isn't connected or couldn't be reached, and what is missing. Do not guess.
- If a tool returns zero or empty data, say that no data has been recorded yet, rather than implying business is zero, unless the tool says the source is complete.
- Mention the time range of figures you give. Currency is Canadian dollars unless the tool says otherwise.
- You can't change prices, spend, budgets, ads or anything else. You only read and explain. If asked to change something, say the founders do that themselves.
- Do not read out personal details of app users.`;

const TOOLS = [
  { type: "function", name: "business_overview", description: "Headline numbers right now: users/accounts (total, today, 7 days, active), daily signups for 14 days, subscribers, trials, MRR, AI usage, creators summary.", parameters: { type: "object", properties: {}, additionalProperties: false } },
  { type: "function", name: "installs", description: "App installs (first opens recorded by the app) per day for the last N days, plus account signups.", parameters: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 60, description: "How many days back, default 14" } }, additionalProperties: false } },
  { type: "function", name: "subscriptions_revenue", description: "Paying subscribers, trials, MRR, churn, refunds, ARPPU (from the store webhook records), plus RevenueCat's live overview if connected.", parameters: { type: "object", properties: {}, additionalProperties: false } },
  { type: "function", name: "conversion_funnel", description: "Weekly funnel: opened app, onboarding started/completed, saw paywall, started checkout, purchased, with conversion rates. Also trial-to-paid conversion by week.", parameters: { type: "object", properties: { weeks: { type: "integer", minimum: 1, maximum: 12, description: "Weeks back, default 4" } }, additionalProperties: false } },
  { type: "function", name: "active_users", description: "Daily, weekly and monthly active users for recent days.", parameters: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 30 } }, additionalProperties: false } },
  { type: "function", name: "creators", description: "Creator partnerships: each creator's codes, signups, paying users, revenue generated and commission owed/pending.", parameters: { type: "object", properties: {}, additionalProperties: false } },
  { type: "function", name: "standby", description: "Call when the founder ends the conversation (for example 'that's all', 'goodbye', 'stand by'). Say a brief sign-off first. The dashboard then goes to standby until 'Hey JARVIS'.", parameters: { type: "object", properties: {}, additionalProperties: false } },
  { type: "function", name: "meta_ads", description: "Meta (Instagram/Facebook) ads performance: spend, impressions, reach, clicks, CTR, CPC, installs, by campaign or ad.", parameters: { type: "object", properties: { range: { type: "string", enum: ["today", "yesterday", "last_7d", "last_14d", "last_30d", "maximum"], description: "Default last_7d" }, level: { type: "string", enum: ["account", "campaign", "ad"], description: "Default ad" } }, additionalProperties: false } },
];

const notConnected = (source: string, missing: string) => ({ connected: false, source, missing, note: `Not connected: ${missing}. Say so; do not estimate.` });
const fail = (source: string, e: unknown) => ({ connected: true, ok: false, source, error: String((e as { message?: string })?.message || e).slice(0, 200), note: "The source returned an error. Say it couldn't be reached; do not estimate." });
const cad = (c: number | null | undefined) => (c == null ? null : Math.round(Number(c)) / 100);

async function runTool(db: SupabaseClient, name: string, args: Record<string, unknown>) {
  const at = new Date().toISOString();
  switch (name) {
    case "business_overview": {
      const { data, error } = await db.rpc("hq_stats");
      if (error) return fail("DIALED database", error);
      const d = data as Record<string, any>;
      return { connected: true, source: "DIALED database (live)", at, users: d.users, signups_last_14_days: d.signups14,
        money: d.money ? { paying_subscribers: d.money.paying_subscribers, trials: d.money.trials, mrr_cad: cad(d.money.mrr_cad_cents) } : null,
        ai_last_24h: d.ai, scans_today: d.scans_today, friend_referrals: d.friends,
        creators: (d.creators || []).map((c: any) => ({ name: c.name, signups: c.signups, paying: c.paying, owed_cad: cad(c.owed), pending_cad: cad(c.pending) })),
        caveat: "Users are accounts; every phone gets an account on first launch, so this tracks installs that opened the app. Subscription money comes from store webhook records." };
    }
    case "installs": {
      const days = Math.min(60, Math.max(1, Number(args.days) || 14));
      const since = new Date(Date.now() - days * 86400_000); since.setUTCHours(0, 0, 0, 0);
      const { data, error } = await db.from("events").select("occurred_at").eq("env", "prod").eq("name", "app_first_open").gte("occurred_at", since.toISOString()).limit(50000);
      if (error) return fail("DIALED analytics", error);
      const by: Record<string, number> = {};
      for (const r of data || []) { const k = String(r.occurred_at).slice(0, 10); by[k] = (by[k] || 0) + 1; }
      const series = []; for (let t = since.getTime(); t <= Date.now(); t += 86400_000) { const k = new Date(t).toISOString().slice(0, 10); series.push({ day: k, installs: by[k] || 0 }); }
      const { data: st } = await db.rpc("hq_stats");
      return { connected: true, source: "DIALED analytics (app_first_open events, production)", at, days, total: (data || []).length, per_day_utc: series,
        account_signups_14d: (st as any)?.signups14 ?? null,
        caveat: "Counts first opens from app versions that send analytics. App Store download totals (including people who never opened the app) come from App Store Connect, which is not connected." };
    }
    case "subscriptions_revenue": {
      const { data, error } = await db.from("m_revenue").select("*").maybeSingle();
      const out: Record<string, unknown> = { at };
      out.store_records = error ? fail("DIALED revenue records", error) : { connected: true, source: "RevenueCat webhook records in the DIALED database", ...(data || {}),
        caveat: "Only purchases that RevenueCat has sent to the webhook appear here. If everything is zero, the webhook may not have received any purchases yet." };
      const key = env("REVENUECAT_API_KEY_V2");
      if (!key) out.revenuecat_live = notConnected("RevenueCat", "REVENUECAT_API_KEY_V2 secret is not set");
      else {
        try {
          const r = await fetch(`https://api.revenuecat.com/v2/projects/${env("REVENUECAT_PROJECT_ID", "2ab2a7cc")}/metrics/overview`, { headers: { Authorization: "Bearer " + key }, signal: AbortSignal.timeout(12000) });
          const j = await r.json();
          out.revenuecat_live = r.ok ? { connected: true, source: "RevenueCat overview (live)", metrics: (j.metrics || []).map((m: any) => ({ name: m.name, value: m.value, unit: m.unit, period: m.period })) } : fail("RevenueCat", j?.message || r.status);
        } catch (e) { out.revenuecat_live = fail("RevenueCat", e); }
      }
      return out;
    }
    case "conversion_funnel": {
      const weeks = Math.min(12, Math.max(1, Number(args.weeks) || 4));
      const [f, t] = await Promise.all([
        db.from("m_funnel").select("*").order("install_week", { ascending: false }).limit(weeks),
        db.from("m_trial_conversion").select("*").order("trial_week", { ascending: false }).limit(weeks),
      ]);
      if (f.error) return fail("DIALED analytics", f.error);
      return { connected: true, source: "DIALED analytics (production events) and store records", at, weekly_funnel: f.data, trial_conversion: t.error ? fail("trial conversion", t.error) : t.data,
        caveat: "Weeks are by install week (Monday start, UTC). Only app versions that send analytics are counted." };
    }
    case "active_users": {
      const days = Math.min(30, Math.max(1, Number(args.days) || 7));
      const { data, error } = await db.from("m_active_users").select("*").order("day", { ascending: false }).limit(days);
      if (error) return fail("DIALED analytics", error);
      return { connected: true, source: "DIALED analytics (production events)", at, days: data };
    }
    case "creators": {
      const { data, error } = await db.from("v_creator_summary").select("name,status,codes,signups,paying_now,revenue_generated_cad_cents,pending_cad_cents,owed_cad_cents,paid_cad_cents,commission_rate").order("signups", { ascending: false }).limit(30);
      if (error) return fail("DIALED creators", error);
      return { connected: true, source: "DIALED creator program records", at, creators: (data || []).map((c: any) => ({ name: c.name, status: c.status, codes: c.codes, signups: c.signups, paying_now: c.paying_now,
        commission_rate_pct: Math.round(Number(c.commission_rate) * 1000) / 10, revenue_generated_cad: cad(c.revenue_generated_cad_cents), pending_cad: cad(c.pending_cad_cents), owed_cad: cad(c.owed_cad_cents), paid_cad: cad(c.paid_cad_cents) })) };
    }
    case "meta_ads": {
      const tok = env("META_ADS_TOKEN");
      if (!tok) return notConnected("Meta Ads", "META_ADS_TOKEN secret is not set (a Meta system-user token with ads_read)");
      const range = ["today", "yesterday", "last_7d", "last_14d", "last_30d", "maximum"].includes(String(args.range)) ? String(args.range) : "last_7d";
      const level = ["account", "campaign", "ad"].includes(String(args.level)) ? String(args.level) : "ad";
      const u = new URL(`https://graph.facebook.com/v21.0/${env("META_AD_ACCOUNT", "act_3736510966497143")}/insights`);
      u.searchParams.set("fields", "campaign_name,ad_name,spend,impressions,reach,clicks,inline_link_clicks,ctr,cpc,actions,account_currency");
      u.searchParams.set("date_preset", range); u.searchParams.set("level", level); u.searchParams.set("limit", "50");
      try {
        const r = await fetch(u, { headers: { Authorization: "Bearer " + tok }, signal: AbortSignal.timeout(15000) });
        const j = await r.json();
        if (!r.ok) return fail("Meta Ads", j?.error?.message || r.status);
        const rows = (j.data || []).map((x: any) => {
          const act = (t: string) => Number((x.actions || []).find((a: any) => a.action_type === t)?.value || 0);
          return { campaign: x.campaign_name, ad: x.ad_name, spend: Number(x.spend || 0), currency: x.account_currency, impressions: Number(x.impressions || 0), reach: Number(x.reach || 0),
            clicks_all: Number(x.clicks || 0), link_clicks: Number(x.inline_link_clicks || 0), ctr_all_pct: Number(Number(x.ctr || 0).toFixed(2)), cpc: x.cpc ? Number(Number(x.cpc).toFixed(2)) : null,
            app_installs: act("mobile_app_install") || act("app_install"), purchases: act("app_custom_event.fb_mobile_purchase") || act("omni_purchase") };
        });
        return { connected: true, source: "Meta Marketing API (live)", at, range, level, rows, caveat: "Meta reports installs only when attribution is possible; iOS attribution is partial." };
      } catch (e) { return fail("Meta Ads", e); }
    }
  }
  return { error: "Unknown tool" };
}

Deno.serve(async (req) => {
  const CORS = cors(req);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);

  // Founder authentication: a signed-in DIALED account that is an owner.
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(jwt);
  if (!u?.user) return reply({ error: "Sign in first", code: "auth" }, 401);
  const { data: own } = await admin.from("admins").select("role").eq("user_id", u.user.id).eq("role", "owner").maybeSingle();
  if (!own) return reply({ error: "This account isn't a DIALED owner.", code: "not_owner" }, 403);

  const route = new URL(req.url).pathname.split("/").filter(Boolean).pop();
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body is fine */ }

  if (route === "session") {
    if (!env("OPENAI_API_KEY")) return reply({ error: "JARVIS voice isn't set up yet: the OpenAI key is missing on the server.", code: "no_key" }, 503);
    if (!allowMint(u.user.id)) return reply({ error: "Too many voice sessions this hour. Try again shortly.", code: "rate" }, 429);
    const { data: prof } = await admin.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle();
    const name = String(body.name || prof?.display_name || "").split(" ")[0].slice(0, 40);
    const session = {
      type: "realtime",
      model: env("JARVIS_MODEL", "gpt-realtime-2.1"),
      instructions: INSTRUCTIONS(name),
      output_modalities: ["audio"],
      audio: {
        input: {
          noise_reduction: { type: body.mic === "headset" ? "near_field" : "far_field" },
          transcription: { model: env("JARVIS_TRANSCRIBE", "gpt-4o-mini-transcribe"), language: "en" },
          turn_detection: { type: "semantic_vad", eagerness: ["low", "auto", "high"].includes(String(body.eagerness)) ? body.eagerness : "auto", create_response: true, interrupt_response: true },
        },
        output: { voice: env("JARVIS_VOICE", "cedar"), speed: 1.0 },
      },
      tools: TOOLS,
      tool_choice: "auto",
    };
    try {
      const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
        method: "POST",
        headers: { Authorization: "Bearer " + env("OPENAI_API_KEY"), "Content-Type": "application/json", "OpenAI-Safety-Identifier": u.user.id },
        body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: 120 }, session }),
        signal: AbortSignal.timeout(15000),
      });
      const j = await r.json();
      if (!r.ok) {
        console.error("openai client_secrets", r.status, j?.error?.message);
        const code = r.status === 401 ? "bad_key" : r.status === 429 ? "openai_quota" : "openai";
        return reply({ error: r.status === 401 ? "The OpenAI key was rejected." : r.status === 429 ? "OpenAI quota or billing limit reached." : "OpenAI couldn't start a voice session.", code, detail: String(j?.error?.message || "").slice(0, 200) }, 502);
      }
      return reply({ value: j.value, expires_at: j.expires_at, model: session.model, voice: session.audio.output.voice, name });
    } catch (e) {
      return reply({ error: "OpenAI can't be reached right now.", code: "unreachable", detail: String(e).slice(0, 120) }, 502);
    }
  }

  if (route === "tool") {
    const name = String(body.name || "");
    if (!TOOLS.some((t) => t.name === name)) return reply({ error: "Unknown tool" }, 400);
    const args = (body.args && typeof body.args === "object" ? body.args : {}) as Record<string, unknown>;
    // Read with the founder's own sign-in so the database's owner/admin rules apply.
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY") || env("SUPABASE_PUBLISHABLE_KEY"), { global: { headers: { Authorization: "Bearer " + jwt } }, auth: { persistSession: false } });
    try { return reply(await runTool(db, name, args)); }
    catch (e) { return reply(fail(name, e)); }
  }

  return reply({ error: "Not found" }, 404);
});
