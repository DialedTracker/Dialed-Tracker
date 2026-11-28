# Getting Dialed onto phones without a Mac

Codemagic builds the iPhone and Android apps in the cloud from your GitHub code, then uploads them to
TestFlight and Google Play. Its free plan includes 500 build minutes a month; one build of each app takes about 15 to 25 minutes.

Bundle ID used everywhere: `com.dialedtracker.app`. If Apple or Google says it's taken, pick another (e.g. `com.yourname.dialed`)
and change it in `capacitor.config.json` and `codemagic.yaml`.

## A. Accounts (do these first, some take days)

| Account | Cost | Wait |
|---|---|---|
| Apple Developer Program (individual) — developer.apple.com/programs | $99 USD a year | usually 1 to 2 days |
| Google Play Console (personal) — play.google.com/console | $25 USD once | ID check, a few days |
| GitHub — github.com | free | none |
| Codemagic — codemagic.io (sign up with GitHub) | free plan | none |
| Supabase, RevenueCat, Anthropic API, a domain | see LAUNCH.md | |

## B. Put the code on GitHub

Create a **private** repository called `dialed-app` and upload everything in this folder (or let Claude push it for you).

## C. Apple setup (on the web, no Mac)

1. developer.apple.com → Certificates, IDs & Profiles → **Identifiers** → + → App IDs → App.
   Bundle ID `com.dialedtracker.app`, and tick **HealthKit** under Capabilities. Save.
2. App Store Connect → Apps → + → New App: name **Dialed**, bundle ID `com.dialedtracker.app`, SKU `dialed`.
3. App Store Connect → Users and Access → **Integrations → App Store Connect API** → + :
   name `Codemagic`, access **App Manager**. Download the `.p8` file (only once!) and note the Issuer ID and Key ID.

## D. Codemagic setup

1. Add the `dialed-app` repository.
2. Team settings → **Integrations → Developer Portal** → connect, name it **Dialed**, and paste the Issuer ID, Key ID and `.p8` file.
3. Team settings → **codemagic.yaml settings → Code signing identities**:
   - iOS certificates → **Generate certificate** → type *Apple Distribution*. (This replaces the Mac step.)
   - Android: Claude made your signing key (file `dialed-android-signing-KEEP-PRIVATE.txt`). Add its 4 values in App settings → Environment variables, group `dialed_android`, each marked Secure. Keep that file safe forever: Google needs this same key for every update.
4. App settings → **Environment variables**, group `dialed_config`. Add what you have so far; the rest can come later:
   `DIALED_SUPABASE_URL`, `DIALED_SUPABASE_ANON_KEY`, `DIALED_REVENUECAT_IOS`, `DIALED_REVENUECAT_ANDROID`,
   `DIALED_SUPPORT_EMAIL`, `DIALED_PRIVACY_URL`, `DIALED_TERMS_URL`, `DIALED_APP_STORE_ID`, `DIALED_APP_STORE_URL`,
   `DIALED_FRIEND_OFFER_YEARLY`, `DIALED_FRIEND_OFFER_MONTHLY`.
5. Start a build of **iPhone → TestFlight**. When it finishes, the build appears in TestFlight in about 15 minutes.
   Install the **TestFlight** app on your iPhone to test it.

## E. Google Play setup

1. Play Console → Create app: **Dialed**, app, free (subscriptions are in-app), and accept the declarations.
2. The first upload is manual: run **Android → Google Play testing** in Codemagic, download the `.aab` from the build page,
   and upload it in Play Console → Testing → **Closed testing** → create a release.
3. For automatic uploads after that: Google Cloud → create a service account with a JSON key, invite its email in
   Play Console → Users and permissions (release manager), and add the JSON as `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS`
   in a Codemagic group named `google_play`.
4. **Personal accounts must run a closed test with at least 12 testers, opted in for 14 days in a row, before production.**
   Recruit 15 to 20 people (friends, family, your first creators) so drop-offs don't restart the clock.

## F. Every update after that

Change the app here with Claude → push to GitHub → Codemagic builds both apps automatically.
Bump `APP_VERSION` in `codemagic.yaml` for each new store release.
