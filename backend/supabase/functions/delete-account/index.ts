// Supabase Edge Function: deletes the signed-in person's account for good.
// Called from Settings > Delete account & data in the app (Apple requires deletion inside the app).
//   1. clears Compete, scan counts, profile name and contact details (delete_my_app_data)
//   2. removes their post photos and videos from storage
//   3. deletes the login itself
// Money records stay for tax law but are no longer linked to the person (see delete_my_account).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return reply({ error: "Sign in first" }, 401);
  const id = u.user.id;

  // 1. database rows, run as the user so the database's own checks apply
  const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false }, global: { headers: { Authorization: auth } },
  });
  const { error: e1 } = await asUser.rpc("delete_my_app_data");
  if (e1) return reply({ error: "Couldn't delete your data. Try again." }, 500);

  // 2. their uploads
  for (let i = 0; i < 20; i++) {
    const { data: files } = await admin.storage.from("posts").list(id, { limit: 100 });
    if (!files?.length) break;
    await admin.storage.from("posts").remove(files.map((f) => `${id}/${f.name}`));
  }

  // 3. the login
  const { error: e3 } = await admin.auth.admin.deleteUser(id);
  if (e3) return reply({ error: "Couldn't finish deleting. Email support." }, 500);
  return reply({ ok: true });
});
