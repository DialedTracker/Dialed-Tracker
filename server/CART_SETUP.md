# Whole-list cart setup (Instacart)

## What each store does

| Store | Country | How the list gets there |
|---|---|---|
| Walmart, Costco, Real Canadian Superstore, Loblaws, Metro, Sobeys | Canada | Whole list in one tap, through Instacart |
| Costco, Kroger, Publix, Safeway, Aldi | US | Whole list in one tap, through Instacart |
| Walmart, Target, Amazon Fresh | US | Item by item: Dialed opens each item in the store's own public search |

## Why it works this way

- **Official API only.** Whole-list sending uses Instacart's official Developer Platform API, which is built for apps like Dialed.
- **What Dialed doesn't do.** It doesn't scrape store sites, log in for people, or use unofficial cart links.
- **Walmart US, Target and Amazon Fresh** don't offer an approved way for an outside fitness app to fill a grocery cart. That's why they stay item by item.
- **Final check.** Have a lawyer review your terms and the Instacart agreement before launch. This is not legal advice.

## Steps

1. **Apply for an API key.** Apply for an Instacart Developer Platform API key at instacart.com/company/business/developers.
   - Start with a development key.
   - Instacart reviews your app before giving you a production key.
2. **Create the worker.** Create a free Cloudflare account, go to Workers → Create, and paste in `cart-worker.js`.
3. **Add the variables** under Settings → Variables:
   - `INSTACART_API_KEY` (as a secret)
   - `INSTACART_ENV` = `dev` while testing, then `prod` once Instacart approves you
   - `ALLOWED_ORIGIN` = `*`
4. **Connect the app.** Deploy, then put the Worker URL into `www/index.html` (`const SHOP_API='https://…'`) and run `npx cap sync`.
5. **Test on a phone.** Build a meal prep, enter a postal code, pick a store, then tap **Fill my cart**. Instacart should open at that store with every item listed.

## Rules to follow

- **Branding.** Follow Instacart's branding and link guidelines (e.g. say "via Instacart").
- **No store logos.** Don't use store logos or anything suggesting a partnership. The app shows only store names, plus a note that Dialed isn't affiliated.
- **Store names in the app.** Store names are used only to describe where the person can shop.
