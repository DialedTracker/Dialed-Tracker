// Dialed "send whole list" server (Cloudflare Worker), v2.
// The app posts its meal-prep list and the chosen store. This calls Instacart's
// official Developer Platform API and returns one link that opens Instacart
// with the whole list, set to the chosen store near the person's postal code.
// The person adds everything to their cart and picks delivery or pickup.
//
// Only Instacart's official API is used. Stores that aren't on Instacart
// (Walmart US, Target, Amazon Fresh) stay item-by-item in the app, which just
// opens each store's own public search page. No scraping, no unofficial cart links.
//
// Setup:
// 1. Cloudflare → Workers → Create → paste this file.
// 2. Settings → Variables:
//      INSTACART_API_KEY  (secret)  your Instacart Developer Platform key
//      INSTACART_ENV      "dev" while testing, "prod" once Instacart approves you
//      ALLOWED_ORIGIN     "*" (the native app sends from capacitor://localhost)
// 3. Deploy and put the Worker URL into the app (SHOP_API in www/index.html).
// The API key never goes into the app.

const IC_BASE = { dev: "https://connect.dev.instacart.tools", prod: "https://connect.instacart.com" };

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ error: "POST only" }, 405, cors);
    let b;
    try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400, cors); }

    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 80)
      .filter(i => i && typeof i.key === "string" && i.key.trim())
      .map(i => ({
        key: i.key.trim().slice(0, 80),
        name: String(i.name || i.key).trim().slice(0, 80),
        qty: clamp(Number(i.qty) || 1, 1, 20),
        display: String(i.display || i.name || i.key).slice(0, 120),
      }));
    if (!items.length) return json({ error: "No items" }, 400, cors);
    const store = String(b.store || "");
    const country = b.country === "CA" ? "CA" : "US";

    try {
      if (!/^(ca|us)_[a-z]+$/.test(store) || ["us_walmart", "us_target", "us_amazon"].includes(store))
        return json({ error: "This store isn't on Instacart", missing: items.map(i => i.key) }, 422, cors);
      return json(await instacart(b, items, country, env), 200, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 502, cors);
    }
  },
};

/* ---------- Instacart: whole list, opened at the chosen store ---------- */
async function instacart(b, items, country, env) {
  const base = IC_BASE[env.INSTACART_ENV === "prod" ? "prod" : "dev"];
  const H = { Authorization: "Bearer " + env.INSTACART_API_KEY, Accept: "application/json", "Content-Type": "application/json" };
  const r = await fetch(base + "/idp/v1/products/products_link", {
    method: "POST", headers: H,
    body: JSON.stringify({
      title: String(b.title || "Dialed meal prep").slice(0, 80),
      link_type: "shopping_list",
      expires_in: 30,
      line_items: items.map(i => ({ name: i.name, display_text: i.display, line_item_measurements: [{ quantity: i.qty, unit: "each" }] })),
      landing_page_configuration: { enable_pantry_items: true },
    }),
  });
  if (!r.ok) throw new Error("Instacart error " + r.status);
  const { products_link_url } = await r.json();

  // Find the exact retailer_key for the chosen store near the person's postal code.
  let key = "";
  const zip = String(b.postal || "").replace(/\s+/g, "").toUpperCase().slice(0, 7);
  if (zip) {
    try {
      const q = new URLSearchParams({ postal_code: zip, country_code: country });
      const rr = await fetch(base + "/idp/v1/retailers?" + q, { headers: H });
      if (rr.ok) {
        const want = norm(b.storeName || "");
        const list = (await rr.json()).retailers || [];
        const hit = list.find(x => norm(x.name) === want) || list.find(x => norm(x.name).includes(want) || want.includes(norm(x.name)));
        if (hit) key = hit.retailer_key;
      }
    } catch (_) {}
  }
  if (!key && b.retailer) key = String(b.retailer).replace(/[^a-z0-9-]/gi, "").slice(0, 60); // best guess from the app
  const url = new URL(products_link_url);
  if (key) url.searchParams.set("retailer_key", key);
  return { url: url.toString(), via: "instacart", retailer_key: key || null, missing: [] };
}

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const clamp = (n, a, b) => Math.min(b, Math.max(a, Math.round(n)));
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { ...headers, "Content-Type": "application/json" } });
