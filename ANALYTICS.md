# DIALED analytics

First-party events go to Supabase (`public.events`, from `backend/supabase/migrations/0017_analytics.sql`).
The app can only add events. Only admins can read them. Money numbers come from the RevenueCat webhook
tables that already exist (`subscriptions`, `transactions`, `webhook_events`).

## What is never sent
Food, meal names, weights, body measurements, photos, names, emails, phone numbers, locations and payment
details. `analytics.js` drops any property whose key looks like those, keeps at most 12 short values per
event, and the database rejects anything over 2 KB. People can turn it off in Settings › Privacy ›
Share usage analytics (this also clears anything waiting to upload).

## Test vs real
Every event has `env`:
- `dev`: browsers and preview pages
- `test`: owner accounts, sandbox (TestFlight) purchases, store-less test builds
- `prod`: everyone else

All metric views count `prod` only.

## Events
| Area | Event | Props |
|---|---|---|
| Install | `app_first_open` (once), `app_open` (each launch / return after 30 min), `campaign_opened` | source, campaign, ref |
| Setup | `onboarding_started`, `onboarding_step_completed`, `onboarding_abandoned`, `onboarding_completed` (once) | index, step (the question, never the answer) |
| Account | `account_creation_started`, `account_creation_completed` (once) | method |
| Paywall | `paywall_viewed`, `plan_selected`, `checkout_started`, `purchase_completed`, `purchase_cancelled`, `purchase_failed`, `checkout_redeem_code`, `free_version_chosen` | source, plan, friend |
| Subscription | `subscription_activated` (once, from the store's own answer), `trial_started` (once), `restore_purchases` | plan, trial, found |
| Welcome film | `welcome_video_started`, `welcome_video_completed`, `welcome_video_skipped`, `welcome_video_failed`, `enter_dialed_pressed` | voice, at (second skipped) |
| Training | `workout_started` (once per workout per day), `first_workout_logged` (once), `workout_completed`, `pr_achieved` | source, sets, full, minutes |
| Food | `meal_logged`, `first_meal_logged` (once) | method (photo / describe / search / barcode), past |
| Runs | `run_started`, `run_completed` | type, indoor |
| Sharing | `progress_card_shared` | kind |
| Use | `tab_viewed` | tab |

Renewals, cancellations, expirations, billing issues and refunds are recorded on the server by
`revenuecat-webhook` (verified by Apple/Google through RevenueCat), not by the app.

## Metric views (Supabase → SQL editor, as an admin)
- `m_active_users`: DAU, WAU, MAU per day (last 60 days)
- `m_retention`: Day 1 / 7 / 30 retention by install week
- `m_funnel`: open → setup → paywall → checkout → purchase by install week, with completion and conversion rates
- `m_onboarding_steps`: people reaching each setup question (where people leave)
- `m_feature_adoption`: share of active people using each feature (30 days)
- `m_welcome_film`: started / completed / skipped / failed, average skip second
- `m_revenue`: paying subscribers, trials, MRR (CAD), 30-day churn, ARPPU, refunds
- `m_trial_conversion`: trials → paid by week

Customer acquisition cost and lifetime value need ad spend: Meta Ads Manager already receives trials and
subscriptions through RevenueCat, so CAC per campaign lives there. LTV ≈ ARPPU ÷ monthly churn from `m_revenue`.

## App Store privacy label
Add **Usage Data › Product Interaction**: collected, linked to the user when signed in, used for
Analytics and App Functionality, **not** used for tracking.
