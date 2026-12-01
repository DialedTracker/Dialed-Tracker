// Supabase Edge Function: sends a new creator their contract through Dropbox Sign.
// Called automatically by the database when a creator is added (or resent by the owner).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   INTERNAL_SECRET            same value as app_settings.internal_secret
//   DROPBOX_SIGN_API_KEY       from Dropbox Sign → API settings
//   DROPBOX_SIGN_TEMPLATE_ID   the template made from "Dialed Creator Agreement"
//   COMPANY_LEGAL_NAME         e.g. "Dialed Fitness Inc."
//   GOVERNING_PROVINCE         e.g. "Alberta"
//   COMPANY_SIGNER_NAME / COMPANY_SIGNER_EMAIL   (optional) you, to countersign
//   DROPBOX_SIGN_TEST_MODE     "true" while testing (not legally binding)
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const env = (k: string) => Deno.env.get(k) ?? "";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  if (!env("INTERNAL_SECRET") || req.headers.get("x-dialed-secret") !== env("INTERNAL_SECRET")) return new Response("Unauthorized", { status: 401 });

  let creatorId = "";
  try { creatorId = String((await req.json()).creator_id || ""); } catch { /* ignore */ }
  if (!/^[0-9a-f-]{36}$/i.test(creatorId)) return new Response("Bad creator id", { status: 400 });

  const { data: c, error } = await db.from("creators")
    .select("id,name,email,commission_rate,commission_months,contract_status,creator_codes(code,active)")
    .eq("id", creatorId).single();
  if (error || !c) return new Response("Creator not found", { status: 404 });
  if (c.contract_status === "signed") return new Response("Already signed");

  const fail = async (msg: string) => {
    await db.from("creators").update({ contract_status: "error", contract_error: msg.slice(0, 500) }).eq("id", c.id);
    return new Response(msg, { status: 502 });
  };

  const code = (c.creator_codes ?? []).find((x: any) => x.active)?.code ?? "(to be assigned)";
  const fields: Record<string, string> = {
    creator_name: c.name,
    creator_email: c.email,
    creator_code: String(code),
    commission_rate: String(Math.round(Number(c.commission_rate) * 10000) / 100),
    commission_duration: c.commission_months ? `${c.commission_months} months from each Referred User's first payment` : "For as long as each Referred User keeps paying",
    company_legal_name: env("COMPANY_LEGAL_NAME"),
    governing_province: env("GOVERNING_PROVINCE"),
    company_signer_name: env("COMPANY_SIGNER_NAME"),
  };

  const signers: any[] = [{ role: "Creator", name: c.name, email_address: c.email, order: 0 }];
  if (env("COMPANY_SIGNER_EMAIL")) signers.push({ role: "Dialed", name: env("COMPANY_SIGNER_NAME") || "Dialed", email_address: env("COMPANY_SIGNER_EMAIL"), order: 1 });

  const r = await fetch("https://api.hellosign.com/v3/signature_request/send_with_template", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(env("DROPBOX_SIGN_API_KEY") + ":"), "Content-Type": "application/json" },
    body: JSON.stringify({
      template_ids: [env("DROPBOX_SIGN_TEMPLATE_ID")],
      subject: "Your Dialed creator agreement",
      message: `Hi ${c.name}, welcome to the Dialed creator program! Please review and sign your agreement. Your code ${code} turns on as soon as it's signed.`,
      signers,
      custom_fields: Object.entries(fields).map(([name, value]) => ({ name, value })),
      metadata: { creator_id: c.id },
      test_mode: env("DROPBOX_SIGN_TEST_MODE") === "true",
    }),
  });
  if (!r.ok) return fail(`Dropbox Sign ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const id = (await r.json())?.signature_request?.signature_request_id;
  if (!id) return fail("Dropbox Sign returned no signature_request_id");

  await db.from("creators").update({ contract_status: "sent", contract_request_id: id, contract_sent_at: new Date().toISOString(), contract_error: null }).eq("id", c.id);
  return new Response("sent");
});
