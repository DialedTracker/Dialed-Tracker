// Puts your keys into the app at build time, so they never sit in GitHub.
// Codemagic: add these as environment variables in a group called "dialed_config".
// Anything left empty keeps the value already in www/index.html.
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '..', 'www', 'index.html');
const MAP = {
  supabaseUrl: 'DIALED_SUPABASE_URL',
  supabaseAnonKey: 'DIALED_SUPABASE_ANON_KEY',
  revenuecatIos: 'DIALED_REVENUECAT_IOS',
  revenuecatAndroid: 'DIALED_REVENUECAT_ANDROID',
  supportEmail: 'DIALED_SUPPORT_EMAIL',
  privacyUrl: 'DIALED_PRIVACY_URL',
  termsUrl: 'DIALED_TERMS_URL',
  instacartApi: 'DIALED_INSTACART_API',
  appStoreId: 'DIALED_APP_STORE_ID',
  appStoreUrl: 'DIALED_APP_STORE_URL',
  friendOfferYearly: 'DIALED_FRIEND_OFFER_YEARLY',
  friendOfferMonthly: 'DIALED_FRIEND_OFFER_MONTHLY',
  friendOfferAndroid: 'DIALED_FRIEND_OFFER_ANDROID',
  friendRewardOffer: 'DIALED_FRIEND_REWARD_OFFER',
  giphyKey: 'DIALED_GIPHY_KEY',
};
const cfg = {};
for (const [k, env] of Object.entries(MAP)) if (process.env[env]) cfg[k] = process.env[env];
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/<script id="dialed-build-config">[\s\S]*?<\/script>\n?/, '');
const tag = `<script id="dialed-build-config">window.DIALED_CONFIG=${JSON.stringify(cfg)};</script>\n`;
const i = html.indexOf('<script>');
if (i < 0) throw new Error('No <script> found in www/index.html');
html = html.slice(0, i) + tag + html.slice(i);
fs.writeFileSync(file, html);
const missing = Object.entries(MAP).filter(([k]) => !cfg[k]).map(([, e]) => e);
console.log(`App settings applied: ${Object.keys(cfg).length} set.` + (missing.length ? ` Not set: ${missing.join(', ')}` : ''));
