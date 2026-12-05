// Supabase Edge Function: the AI food scanner for the phone app.
// The app sends 1-3 food photos (or a meal description) plus its instructions;
// this function asks the vision model and returns the JSON the app expects.
//
// Secrets (Supabase -> Edge Functions -> Secrets):
//   ANTHROPIC_API_KEY   from console.anthropic.com (keep it here, never in the app)
//   AI_MODEL            optional, smarter model for tie-break scans, default "claude-sonnet-5-5"
//   AI_MODEL_FAST       optional, fast model for chats and scans, default "claude-haiku-5-5"
//   SCAN_LIMIT          optional, AI calls per person per day, default 60 (a photo scan uses up to 2;
//                       the app itself allows 25 photo scans a day on the full plan)
//
// Only signed-in phones can call it (every phone gets an anonymous account on first launch).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => (Deno.env.get(k) ?? d).trim();
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM =
  "You are the nutrition engine inside the Dialed fitness app. Estimate foods, portions, calories and macros " +
  "from the user's photos or description. Follow the app's instructions exactly and reply with one JSON object only, " +
  "no prose. If there is no food in the input, say so in the JSON as instructed. Never give medical advice.";

const ASSIST =
  "You are the friendly in-app assistant for the Dialed fitness app. Follow the app's instructions in the message, " +
  "including the assistant's name and safety rules. Reply with one JSON object only, no prose outside it.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);

  // who is asking
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return reply({ error: "Sign in first" }, 401);

  let body: { prompt?: string; mode?: string; images?: { type?: string; data?: string }[] } = {};
  try { body = await req.json(); } catch { return reply({ error: "Bad request" }, 400); }
  const prompt = String(body.prompt || "").slice(0, body.mode === "assistant" ? 20000 : 8000);
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, 3);
  if (!prompt) return reply({ error: "Nothing to scan" }, 400);
  for (const im of images) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(String(im.type || "image/jpeg"))) return reply({ error: "Use a JPG or PNG photo" }, 400);
    if (!im.data || im.data.length > 2_800_000) return reply({ error: "Photo too large" }, 413);   // about 2 MB
  }

  if (!env("ANTHROPIC_API_KEY")) return reply({ error: "AI scanning isn't set up yet (missing AI key).", code: "no_key" }, 503);
  // daily cap, counted before calling the model so it can't be run up
  const { data: n, error: capErr } = await admin.rpc("use_scan", { p_user: u.user.id, p_limit: Number(env("SCAN_LIMIT", "60")) });
  if (capErr) return reply({ error: "Try again in a minute" }, 503);
  if (n === null) { admin.from("ai_events").insert({ user_id: u.user.id, mode: String(body.mode || "scan"), ok: false, status: 429, code: "daily_limit", ms: 0 }).then(() => {}, () => {}); return reply({ error: "You've hit today's scan limit. It resets tomorrow.", code: "daily_limit" }, 429); }

  const content = [
    ...images.map((im) => ({ type: "image", source: { type: "base64", media_type: im.type || "image/jpeg", data: im.data } })),
    { type: "text", text: prompt },
  ];
  // Speed: chats and the two scan passes use the fast model; only the tie-break ("judge") uses the smarter one.
  const mode = body.mode === "assistant" || body.mode === "judge" ? body.mode : "scan";
  const FAST = env("AI_MODEL_FAST", "claude-haiku-5-5"), SMART = env("AI_MODEL", "claude-sonnet-5-5");
  const first = mode === "judge" ? SMART : FAST, backup = first === FAST ? SMART : FAST;
  const t0 = Date.now();
  let attempts = 0, used = first;
  const log = (ok: boolean, status: number, code: string) =>
    admin.from("ai_events").insert({ user_id: u.user.id, mode, model: used, ok, status, code, ms: Date.now() - t0, attempts }).then(() => {}, () => {});
  const fail = async (msg: string, http: number, code: string, status = 0, detail = "") => {
    await log(false, status, code);
    return reply({ error: msg, code, status, detail: detail.slice(0, 200) }, http);
  };

  // Reliability: retry when Anthropic is busy or overloaded, and switch to the other model on the last try.
  let r: Response | null = null, detail = "";
  for (attempts = 1; attempts <= 3; attempts++) {
    used = attempts === 3 ? backup : first;
    try {
      r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { authorization: "Bearer " + env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: used, max_tokens: mode === "assistant" ? 1000 : 4000, system: mode === "assistant" ? ASSIST : SYSTEM, messages: [{ role: "user", content }] }),
        signal: AbortSignal.timeout(mode === "assistant" ? 30000 : 60000),
      });
    } catch { r = null; }
    if (r && r.ok) break;
    const st = r ? r.status : 0;
    if (r) { try { const e = await r.json(); detail = String(e?.error?.message || e?.error?.type || ""); } catch { detail = ""; } }
    console.error("anthropic", attempts, used, st, detail);
    const retryable = !r || st === 429 || st === 529 || st >= 500 || (st === 404 && attempts < 3);
    if (!retryable || attempts === 3) break;
    await new Promise((res) => setTimeout(res, attempts * 700));
  }
  if (!r) return await fail("The scanner can't be reached. Try again.", 502, "unreachable");
  if (!r.ok) {
    const st = r.status;
    if (st === 401 || st === 403) return await fail("AI scanning isn't set up correctly (AI key rejected).", 503, "bad_key", st, detail);
    if (/credit|billing|balance/i.test(detail)) return await fail("AI scanning is paused (AI account out of credit).", 503, "no_credit", st, detail);
    if (st === 404 || /model/i.test(detail)) return await fail("AI scanning isn't set up correctly (model not available).", 503, "bad_model", st, detail);
    if (st === 429 || st === 529 || st >= 500) return await fail("The scanner is busy. Try again in a moment.", 503, "busy", st, detail);
    return await fail("Couldn't scan that. Try again.", 502, "api_" + st, st, detail);
  }

  const out = await r.json();
  const text = (out.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  // Pull the JSON out of the reply (handles code fences and text around it).
  const clean = text.replace(/```(?:json)?/gi, "").trim();
  const a = clean.indexOf("{"), b = clean.lastIndexOf("}");
  if (a >= 0 && b > a) { try { const j = JSON.parse(clean.slice(a, b + 1)); await log(true, 200, "ok"); return reply(j); } catch { /* fall through */ } }
  // Chats: if the model answered in plain text, send that as the reply instead of failing.
  if (mode === "assistant" && clean) { await log(true, 200, "text"); return reply({ reply: clean.replace(/^\{?\s*"?reply"?\s*:?\s*"?/, "").replace(/"?\s*\}?$/, "").slice(0, 3000) }); }
  console.error("unreadable", out.stop_reason, clean.slice(0, 300));
  const cut = out.stop_reason === "max_tokens";
  return await fail(cut ? "That took too long to describe. Try fewer items or a closer photo." : "Couldn't read that. Try another photo.", 422, cut ? "too_long" : "unreadable", 200);
});
