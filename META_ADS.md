# Meta ads for DIALED

How DIALED measures Meta (Facebook / Instagram) ads. This is the standard setup for subscription apps.

| Piece | What it does |
| --- | --- |
| Meta SDK in the app (`native/ios/DialedMetaPlugin.swift`) | Counts installs and app opens from Meta ads, and logs "Complete registration" when setup is finished. |
| Apple's tracking prompt | Shown once, when the person taps through at the end of setup, just before the plans screen. |
| RevenueCat → Meta (Conversions API) | Sends trial starts, subscriptions and renewals to Meta, so campaigns can optimise for paying users. |
| SKAdNetwork IDs | Let Apple credit installs to Meta even when someone says no to tracking. |

The app never logs purchases itself. RevenueCat sends them, so they are not counted twice.

## Turning it on

All of this stays **off** until the two Codemagic variables are set. Builds without them have no Meta SDK and no tracking prompt.

1. **Meta for Developers** (developers.facebook.com): create an app (type: Business). Then:
   - add iOS with bundle ID `com.dialedtracker.app` and App Store ID `6840281993`;
   - under App settings › Advanced, copy the **Client token**;
   - turn **off** "Log in-app events automatically", because RevenueCat sends purchases.
2. **Codemagic** › Team › Global variables › group `dialed_config`: add `DIALED_META_APP_ID` (the app ID, digits only) and `DIALED_META_CLIENT_TOKEN`. Mark both secret, and never paste them into chat or GitHub.
3. **Events Manager**: connect the app to the DIALED ad account. Then create a Conversions API token for the app's dataset.
4. **RevenueCat** › Integrations › Meta Ads: choose Conversions API, and add the dataset ID and the token.
5. **App Store Connect** › App Privacy: add "Device ID" and "Product interaction", used for third-party advertising and for tracking. Update the privacy policy to say DIALED uses Meta to measure ads.
6. Build the next version (1.4) and submit it.

## First campaign

- **Objective:** App promotion. **App:** DIALED (App Store).
- **Optimise for:** app installs for the first ~50 trials, then switch to "Start trial" once RevenueCat events show in Events Manager.
- **Placements:** Advantage+ (Instagram Reels and Stories do best for fitness).
- **Audience:** Canada, ages 18–40. Broad, no interests at first.
- **Creative:** 3–5 vertical 9:16 videos of 15–30 s that show the app (the food scan, the rings, a workout), plus the 6 clean image posts.
- **Budget:** chosen by the owner. Nothing spends until they confirm it.
