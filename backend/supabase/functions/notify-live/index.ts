// Supabase Edge Function: Dialed Live → push notification to every phone.
// Called by the database (trigger live_push in 0010_live_push.sql) right after an owner posts.
// It reads the newest message itself and sends each message once, so a stray or repeated
// call can't send anything fake or twice.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   APNS_KEY      the whole .p8 file from Apple Developer → Keys (Apple Push Notifications service)
//   APNS_KEY_ID   the 10-character Key ID shown next to that key
//   APNS_TEAM_ID  your 10-character Team ID (Apple Developer → Membership)
//   APNS_BUNDLE   optional, default com.dialedtracker.app
// Settings: Verify JWT = off (the database calls it without a user token).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => (Deno.env.get(k) ?? d).trim();
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const ok = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ error: "POST only" }, 405);
  let owner = "", post = "";
  try { const j = await req.json(); owner = String(j?.owner || ""); post = String(j?.post || ""); } catch { /* empty */ }
  if (/^[0-9a-f-]{36}$/i.test(post)) return sendPost(post);
  if (!/^[0-9a-f-]{36}$/i.test(owner)) return ok({ error: "bad owner" }, 400);

  // 1) the newest message on that owner's Dialed Live row
  const { data: row } = await db.from("app_docs").select("data").eq("collection", "news").eq("id", owner).maybeSingle();
  const items = (row?.data?.items ?? []) as { id?: string; t?: number; x?: string; g?: unknown }[];
  const m = items[items.length - 1];
  if (!m?.id) return ok({ sent: 0, why: "no message" });
  if (!m.t || Date.now() - Number(m.t) > 15 * 60 * 1000) return ok({ sent: 0, why: "old message" });

  // 2) only an owner's posts are pushed (the table rule already allows only owners to write 'news')
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", owner).eq("role", "owner").maybeSingle();
  if (!adm) return ok({ sent: 0, why: "not an owner" });

  // 3) send each message once
  const key = `${owner}:${m.id}`;
  const { error: dup } = await db.from("push_sent").insert({ msg_key: key });
  if (dup) return ok({ sent: 0, why: "already sent" });

  const text = String(m.x || "").replace(/\s+/g, " ").trim();
  const body = text ? (text.length > 160 ? text.slice(0, 157) + "…" : text) : (m.g ? "New GIF from the Dialed team" : "New update from the Dialed team");

  return deliver(key, m.id!, "Dialed Live", body, false);
});

// DIALED Live v2: a row in live_posts (0015_live_v2.sql). Pushed once, only if an admin wrote it
// and it is published now. "important" phones only get pinned posts and big drops.
async function sendPost(id: string) {
  const { data: p } = await db.from("live_posts").select("id,author,kind,title,body,meta,pinned,publish_at,created_at,deleted_at").eq("id", id).maybeSingle();
  if (!p || p.deleted_at) return ok({ sent: 0, why: "no post" });
  const at = new Date(p.publish_at).getTime();
  if (at > Date.now() + 60_000) return ok({ sent: 0, why: "scheduled" });
  if (Date.now() - at > 30 * 60 * 1000) return ok({ sent: 0, why: "old post" });
  if (p.meta?.legacy) return ok({ sent: 0, why: "copied post" });
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", p.author).maybeSingle();
  if (!adm) return ok({ sent: 0, why: "not an admin" });
  await db.from("live_posts").update({ pushed_at: new Date().toISOString() }).eq("id", id);
  const label: Record<string, string> = { poll: "New poll", challenge: "New challenge", feature: "New feature", skin: "Skin preview",
    countdown: "Countdown", founder: "From the founders", milestone: "Community milestone", voice: "Voice message", media: "New post" };
  const text = String(p.title || p.body || p.meta?.q || "").replace(/\s+/g, " ").trim();
  const body = text ? (text.length > 160 ? text.slice(0, 157) + "…" : text) : (label[p.kind] || "New update from the DIALED team");
  const title = p.pinned ? "DIALED Live · Pinned" : (label[p.kind] && text ? `DIALED Live · ${label[p.kind]}` : "DIALED Live");
  const important = !!p.pinned || ["feature", "skin", "countdown"].includes(p.kind);
  return deliver(`post:${id}`, id, title, body, important, { post: id });
}

async function deliver(key: string, collapse: string, title: string, body: string, important: boolean, extra: Record<string, string> = {}) {
  // the old path already claimed its push_sent row; posts claim theirs here so each is sent once
  if (key.startsWith("post:")) {
    const { error: dup } = await db.from("push_sent").insert({ msg_key: key });
    if (dup) return ok({ sent: 0, why: "already sent" });
  }
  // every phone with Dialed Live updates on (and, for everyday posts, set to "all")
  const tokens: { token: string; platform: string }[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from("push_tokens").select("token,platform").eq("live", true);
    if (!important) q = q.or("live_mode.is.null,live_mode.eq.all");
    let { data, error } = await q.range(from, from + 999);
    if (error && !important) ({ data, error } = await db.from("push_tokens").select("token,platform").eq("live", true).range(from, from + 999));
    if (error) return ok({ error: "tokens" }, 500);
    tokens.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const ios = tokens.filter((t) => t.platform === "ios").map((t) => t.token);
  if (!ios.length) return ok({ sent: 0, why: "no phones yet" });
  if (!env("APNS_KEY") || !env("APNS_KEY_ID") || !env("APNS_TEAM_ID")) return ok({ sent: 0, why: "APNs keys not set" }, 503);

  const jwt = await apnsJwt();
  const payload = JSON.stringify({ aps: { alert: { title, body }, sound: "default", "thread-id": "dialed-live" }, tab: "live", ...extra });
  const topic = env("APNS_BUNDLE", "com.dialedtracker.app");
  let sent = 0;
  const dead: string[] = [];

  // send in small parallel batches
  for (let i = 0; i < ios.length; i += 25) {
    await Promise.all(ios.slice(i, i + 25).map(async (tok) => {
      try {
        const r = await fetch(`https://api.push.apple.com/3/device/${tok}`, {
          method: "POST",
          headers: { authorization: `bearer ${jwt}`, "apns-topic": topic, "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": collapse.slice(0, 64) },
          body: payload,
        });
        if (r.ok) { sent++; return; }
        const reason = (await r.json().catch(() => ({})))?.reason ?? "";
        if (r.status === 410 || ["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"].includes(reason)) dead.push(tok);
        else console.error("apns", r.status, reason);
      } catch (e) { console.error("apns fetch", String(e)); }
    }));
  }
  if (dead.length) await db.from("push_tokens").delete().in("token", dead);
  await db.from("push_sent").update({ devices: sent }).eq("msg_key", key);
  return ok({ sent, removed: dead.length });
}

// Apple's provider token: ES256 JWT signed with the .p8 key (valid up to 1 hour; made fresh each call).
async function apnsJwt() {
  const pem = env("APNS_KEY").replace(/\\n/g, "\n");
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const b64 = (b: Uint8Array | string) =>
    btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const head = b64(JSON.stringify({ alg: "ES256", kid: env("APNS_KEY_ID") }));
  const claims = b64(JSON.stringify({ iss: env("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) }));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, new TextEncoder().encode(`${head}.${claims}`)));
  return `${head}.${claims}.${b64(sig)}`;
}
