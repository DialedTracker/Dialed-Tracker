// Supabase Edge Function: Dropbox Sign tells us when a contract is viewed, signed or declined.
// Set this function's URL as the callback URL in Dropbox Sign (API settings → Account callback).
// Deploy with --no-verify-jwt. Secrets: DROPBOX_SIGN_API_KEY (also used to verify each event).
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const KEY = Deno.env.get("DROPBOX_SIGN_API_KEY") ?? "";
const OK = () => new Response("Hello API Event Received", { headers: { "Content-Type": "text/plain" } });

async function hmacHex(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  let payload: any;
  try { payload = JSON.parse(String((await req.formData()).get("json") ?? "")); } catch { return new Response("Bad payload", { status: 400 }); }
  const ev = payload?.event ?? {};
  const expected = await hmacHex(KEY, `${ev.event_time}${ev.event_type}`);
  if (!KEY || !safeEqual(expected, String(ev.event_hash ?? ""))) return new Response("Bad signature", { status: 401 });

  if (ev.event_type === "callback_test") return OK();
  const sr = payload.signature_request ?? {};
  const requestId = sr.signature_request_id;
  const creatorId = sr.metadata?.creator_id;
  if (!requestId) return OK();

  // Find the creator by the request id (and the metadata as a cross-check)
  const { data: c } = await db.from("creators").select("id,contract_status").eq("contract_request_id", requestId).maybeSingle();
  if (!c || (creatorId && c.id !== creatorId)) return OK();   // not one of ours: acknowledge and ignore

  const now = new Date().toISOString();
  switch (ev.event_type) {
    case "signature_request_viewed":
      if (c.contract_status === "sent") await db.from("creators").update({ contract_status: "viewed" }).eq("id", c.id);
      break;
    case "signature_request_declined":
      await db.from("creators").update({ contract_status: "declined" }).eq("id", c.id);
      break;
    case "signature_request_all_signed":
      await db.from("creators").update({ contract_status: "signed", agreement_signed_at: now }).eq("id", c.id);
      break;
    case "signature_request_downloadable": {
      // Save the signed PDF to the private "contracts" bucket
      const f = await fetch(`https://api.hellosign.com/v3/signature_request/files/${requestId}?file_type=pdf`, {
        headers: { Authorization: "Basic " + btoa(KEY + ":") },
      });
      if (f.ok) {
        const path = `${c.id}/${requestId}.pdf`;
        const { error } = await db.storage.from("contracts").upload(path, await f.arrayBuffer(), { contentType: "application/pdf", upsert: true });
        if (!error) await db.from("creators").update({ contract_pdf_path: path }).eq("id", c.id);
      }
      break;
    }
  }
  return OK();
});
