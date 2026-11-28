# Dialed: what to fill in before the App Store

Everything in the app is built. These are the accounts and keys only you can create.
All app settings live in one place: the `DIALED_CONFIG` block at the top of the main script in `www/index.html`.

| Setting | Where to get it |
|---|---|
| `supabaseUrl`, `supabaseAnonKey` | Supabase → Project settings → API |
| `revenuecatIos`, `revenuecatAndroid` | RevenueCat → Project → API keys |
| `supportEmail` | Your support inbox, e.g. support@getdialed.app |
| `privacyUrl`, `termsUrl` | Where you host the `site/` folder (step 4) |
| `instacartApi` | Optional, later: the cart worker URL once Instacart approves your key |
| `appStoreId`, `appStoreUrl` | App Store Connect → App Information (Apple ID) and your app's store link |
| `friendOfferYearly`, `friendOfferMonthly` | The two custom offer codes from step 2b |
| `friendOfferAndroid` | The Google Play offer tag from step 2b (default `friend20`) |
| `friendRewardOffer` | The promotional offer ID from step 2b (default `friend_free_month`) |

## 1. Supabase (backend for Compete, posts, AI scanning, account deletion)

1. Run the migrations in `dialed-backend/supabase/migrations` in order (0001 → 0005) in the SQL editor.
2. Authentication → Providers → **Anonymous sign-ins: ON**. Every phone gets a private account automatically; nobody has to sign up.
3. Deploy the functions: `supabase functions deploy ai-scan delete-account` (plus the existing ones).
4. Edge Functions → Secrets: add `ANTHROPIC_API_KEY` (from console.anthropic.com). Optional: `AI_MODEL`, `SCAN_LIMIT`.
5. Add yourself to `admins` (see the backend SETUP.md) so you can review reports in the app.

## 2. App Store Connect + RevenueCat (payments)

1. Create two auto-renewing subscriptions in one group: yearly ($119.99 CAD) and monthly ($15 CAD).
2. On the **yearly** one, add an introductory offer: **Free, 3 days**. The paywall already shows this trial.
3. In RevenueCat, add both products to the `current` offering as Annual and Monthly, with the entitlement `pro`.
4. Paste the RevenueCat keys into `DIALED_CONFIG`. Real prices then come from the store automatically.

### 2b. Refer a friend (20% off for friends, a free month for the referrer)

Apple only allows discounts it controls, so the store does the discounting:

1. **Offer codes (friends' 20%)**: App Store Connect → your subscription → Offer Codes → create two **custom codes** for new customers:
   yearly, *pay up front* or *pay as you go*, 20% off for 1 year (e.g. `FRIEND20Y`), and monthly, 20% off for 1 month (e.g. `FRIEND20M`).
   Set a high redemption limit. Put both codes in `DIALED_CONFIG`.
2. **Promotional offer (referrer who already pays)**: on both subscriptions add a promotional offer, *Free, 1 month*, identifier `friend_free_month`.
   In RevenueCat add your App Store subscription key (In-App Purchase Key) so it can sign promotional offers.
3. **Google Play**: on each base plan add a developer-determined offer, 20% off the first period, eligibility *new customers*, tag `friend20`.
4. **Webhook secret**: in Supabase Edge Function secrets add `REVENUECAT_SECRET_KEY` (RevenueCat → API keys → secret). Referrers who aren't paying get their free month automatically; paying referrers see **Claim your free month** in the app.

The app checks every code with your backend, blocks self-referrals and repeat use, and caps rewards at 12 a year.

## 3. Install the extra plugins

```bash
npm install @supabase/supabase-js @capacitor-community/in-app-review
npm run vendor && npx cap sync
```

## 4. Host the legal pages

Drag the `site/` folder onto Netlify Drop (or any host). Replace `support@YOURDOMAIN.com` in the pages with your real email first.
Put the privacy URL in App Store Connect and in `DIALED_CONFIG`.

## 5. Before you submit

- Make a review account: install the TestFlight build, add a leaderboard name, log a meal and a workout, so the reviewer sees real content.
- Review notes for Apple: "Subscriptions are in the paywall after setup. Compete is under the Compete tab; tap ⋯ on any post or person to report or block. AI food scanning asks for permission before the first scan."
- Answer the age rating questions honestly (AI features, wellness content, user posts).
