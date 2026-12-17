# Dialed backend: setup

This is the private backend for Dialed. It tracks money in, profit, creators, creator codes, commissions and payouts, plus users' emails, phone numbers and marketing consent.

## What's inside

| File | What it does |
|---|---|
| `supabase/migrations/0001_dialed_backend.sql` | The whole database: tables, security rules, money logic, reports |
| `supabase/migrations/0002_schedule.sql` | A daily job that moves commissions out of their 30-day hold so they can be paid |
| `supabase/functions/revenuecat-webhook/index.ts` | Receives every purchase, renewal, cancellation and refund from RevenueCat |
| `supabase/migrations/0003_creator_contracts.sql` | Sends the creator contract automatically; no signature, no code, commission or payout |
| `supabase/functions/send-creator-contract/index.ts` | Sends the contract through Dropbox Sign |
| `supabase/functions/esign-webhook/index.ts` | Marks the contract viewed, signed or declined and saves the signed PDF |
| `supabase/migrations/0004_app_backend.sql` | What the phone app runs on: Compete (leaderboards, cheers, posts, likes), reports, leaderboard names with a word filter, post photo storage, the daily AI scan cap |
| `supabase/migrations/0005_refer_a_friend.sql` | Refer a friend: personal codes, who referred whom, free-month rewards (max 12 a year), and an admin view `friend_referrals_admin` |
| `supabase/migrations/0012_verified.sql` | Verified check marks: owners (admins with role owner) and active creators linked to an app account; optional manual list `verified_users` |
| `supabase/migrations/0013_skins.sql` | Skins: lets the app save each user's equipped skin, unlocked skins and the reveals they've seen to their account (app_docs collection `skins`). Also allows the existing `refs` collection the app already writes. |
| `supabase/functions/ai-scan/index.ts` | The AI food scanner. Keeps your Anthropic key on the server and caps scans per person per day |
| `supabase/functions/delete-account/index.ts` | Settings → Delete account: removes Compete data, posts, contact details and the login |

## How money flows

1. **A person subscribes** in the app.
   - Apple or Google charges the card. Card numbers never touch your servers.
2. **The purchase reaches the backend.**
   - RevenueCat notices the purchase and calls the webhook.
   - The webhook records the sale in `transactions`: gross, tax, store fee and net, converted to CAD.
3. **The creator earns a commission.**
   - If the person used a creator code, a commission is created (default 20% of net).
   - It sits in a 30-day hold, because refunds usually happen in that window.
4. **Refunds reverse it.**
   - If the purchase is refunded during the hold, the commission is cancelled.
   - If the creator was already paid, the amount is taken back from their next payout.
5. **Commissions get paid.**
   - The daily job approves commissions once the hold is over.
   - Once a month you run `select create_payouts();` to make one payout per creator owed at least $50.
   - Pay the creator with Stripe Connect, then mark the payout `paid`.
6. **Expenses give you profit.**
   - Log costs in `expenses`: AI, hosting, ads and so on.
   - Profit = net revenue − commissions − expenses.

## Tables

- **People:**
  - `profiles`: one row per user.
  - `contacts`: email and phone, locked down.
  - `consents`: proof of opt-in for email, SMS and push, with the exact wording the user saw.
- **Creators:**
  - `creators`: commission rate, how many months commissions last, hold days, minimum payout, Stripe Connect ID, tax-form status.
  - `creator_codes`: the codes users type in.
  - `referrals`: which creator each user came from. First code wins, one per user.
- **Money:**
  - `products`, `subscriptions`.
  - `transactions`: every dollar in, with refunds as negative rows.
  - `expenses`.
- **Payouts:**
  - `commissions`: pending → approved → paid, or reversed.
  - `payouts`.
- **Safety:**
  - `admins`: only these accounts can see business data.
  - `audit_log`: who changed creators, rates, payouts or expenses, and when.
  - `webhook_events`: every payment event, kept so nothing is counted twice.

## Reports (admins only)

| View | Shows |
|---|---|
| `v_revenue_monthly` | Gross, refunds, tax, store fees, net revenue, new and renewing subscribers |
| `v_profit_monthly` | Net revenue − commissions − expenses = profit |
| `v_mrr` | Paying subscribers, trials, monthly recurring revenue |
| `v_creator_summary` | Per creator: codes, sign-ups, paying now, revenue brought in, pending / owed / paid |
| `v_users_admin` | Each user's email, phone, plan, creator code, lifetime revenue, marketing consent |

## Security

- **No card numbers stored, ever.** Apple, Google and Stripe hold them.
- **Row level security on every table.**
  - Users see only their own profile, contact info, subscription and referral.
  - Business data is visible only to accounts in `admins`.
  - Only the `owner` role can change creators, rates, expenses and payouts.
- **Money can only be written by the server.** The app can't call `record_transaction` or `approve_due_commissions`.
- **Account deletion is built in.** `delete_my_account()` erases email and phone (Apple requires this). Money records are kept for tax law but unlinked from the person.
- **Turn on 2-factor login** for your Supabase account: Account → Security.
- **Never put the `service_role` key in the app.** It belongs only in the Edge Function.

## Setup (about 30 minutes)

1. **Create the project.** Create a Supabase project at supabase.com and pick a Canadian region if offered, or US.
2. **Create the database.** Go to **SQL Editor**, paste `0001_dialed_backend.sql`, and click Run.
3. **Schedule the daily job.** Go to **Database → Extensions**, enable `pg_cron`, then run `0002_schedule.sql`.
4. **Make yourself the owner.**
   - Sign up in the app with your own email (or Authentication → Add user).
   - Then run:
     ```sql
     insert into admins(user_id, role)
     select id, 'owner' from auth.users where email = 'you@yourdomain.com';
     ```
5. **Deploy the webhook:**
   ```bash
   npm i -g supabase
   supabase login
   supabase link --project-ref YOUR_REF
   supabase functions deploy revenuecat-webhook --no-verify-jwt
   supabase secrets set REVENUECAT_WEBHOOK_AUTH="Bearer <long random string>" USD_TO_CAD=1.38
   ```
6. **Connect RevenueCat.** In **Integrations → Webhooks**:
   - URL: `https://YOUR_REF.supabase.co/functions/v1/revenuecat-webhook`
   - Authorization header: the same `Bearer <long random string>`.
   - In the app, log users into RevenueCat with their **Supabase user id** so purchases link to the right person.
7. **Add a creator:**
   ```sql
   insert into creators(name, email, country, commission_rate) values ('Coach Kay', 'kay@example.com', 'CA', 0.20) returning id;
   insert into creator_codes(code, creator_id) values ('KAY20', '<id from above>');
   ```

## Creator contracts (sent automatically)

Adding a creator emails them the **Dialed Creator Agreement** to sign through Dropbox Sign. Their code only works, and they only earn and get paid, once it's signed.

1. **Finalize the agreement.** Have a lawyer review the Dialed Creator Agreement doc.
2. **Make a Dropbox Sign template:**
   - Sign up at sign.dropbox.com and choose a plan that includes the API.
   - Upload the agreement as a **Template** with two signer roles: `Creator` and `Dialed`.
   - Add text fields named exactly: `creator_name`, `creator_email`, `creator_code`, `commission_rate`, `commission_duration`, `company_legal_name`, `governing_province`, `company_signer_name`.
3. **Run the contract code.** In Supabase, enable the `pg_net` extension, then run `0003_creator_contracts.sql`.
4. **Deploy both functions:**
   ```bash
   supabase functions deploy send-creator-contract --no-verify-jwt
   supabase functions deploy esign-webhook --no-verify-jwt
   supabase secrets set INTERNAL_SECRET="<long random string>" DROPBOX_SIGN_API_KEY="..." \
     DROPBOX_SIGN_TEMPLATE_ID="..." COMPANY_LEGAL_NAME="Dialed Fitness Inc." GOVERNING_PROVINCE="Alberta" \
     COMPANY_SIGNER_NAME="Your Name" COMPANY_SIGNER_EMAIL="you@yourdomain.com" DROPBOX_SIGN_TEST_MODE=true
   ```
5. **Tell the database where the sending function is:**
   ```sql
   insert into app_settings values
     ('contract_function_url', 'https://YOUR_REF.supabase.co/functions/v1/send-creator-contract'),
     ('internal_secret', '<same long random string>');
   ```
6. **Connect the callback.** In Dropbox Sign → API settings, set the **callback URL** to `https://YOUR_REF.supabase.co/functions/v1/esign-webhook`.
7. **Test, then go live.** Add a test creator with your own email and sign it. When it works, set `DROPBOX_SIGN_TEST_MODE=false`, because test-mode contracts aren't legally binding.

**What gets enforced:**
- **Signing turns the code on.** A creator's code works only after both of you sign.
- **No signature, no commission or payout.** Sales are still recorded.
- **Locked terms.** A signed creator's rate, commission length, hold or minimum can't change without a new contract.
- **Resend.** If the email is lost or they declined: `select resend_creator_contract('<creator id>');`
- **Signed PDFs** are saved in Supabase → Storage → `contracts` (private).

## Everyday use

```sql
select * from v_profit_monthly;          -- profit by month
select * from v_mrr;                     -- recurring revenue now
select * from v_creator_summary;         -- what each creator brought in and is owed
select create_payouts();                 -- monthly: build payouts
update payouts set status = 'paid', stripe_transfer_id = 'tr_...' where id = '...';
insert into expenses(occurred_on, category, vendor, amount_cad_cents) values (current_date, 'ai', 'Anthropic', 4200);
```

All amounts are in **cents** (1500 = $15.00).

## Before launch

- **Privacy policy:** say what you collect (email, phone, purchases) and why.
- **Creator agreement:** set the rate, how long commissions last, the 30-day hold, refund clawbacks and the payout minimum.
- **Opt-in for marketing:** collect email and SMS marketing opt-in with an unticked checkbox, and store each answer in `consents`. This is required by CASL in Canada and by US texting rules.
- **Legal review:** have a lawyer or accountant check the above. This is not legal or tax advice.


## Phone app backend (0004)

- Turn on **Anonymous sign-ins** (Authentication → Providers). Each phone gets a private account on first launch.
- Secrets for `ai-scan`: `ANTHROPIC_API_KEY` (required), `AI_MODEL` and `SCAN_LIMIT` (optional).
- Reports: owners see a **Reports to review** card at the top of Compete in the app, with Remove post, Remove player and Dismiss. You can also read them in the `app_docs` table where `collection = 'reports'`.
- Apple expects a response to reports within a reasonable time; check at least daily after launch.


## Refer a friend (0005)

- The RevenueCat webhook now also rewards referrers on a friend's first payment. Add the secret `REVENUECAT_SECRET_KEY` so it can grant the free month.
- Rewards with status `pending` didn't get granted (no key or RevenueCat error); grant them in RevenueCat → Customer → Grant entitlement, then set `reward_status = 'granted'`.
- See every referral in the `friend_referrals_admin` view.
