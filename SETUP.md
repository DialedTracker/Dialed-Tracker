> **No Mac? Start with `BUILD_WITHOUT_MAC.md`.** Codemagic builds both apps in the cloud using `codemagic.yaml` and the scripts in `scripts/`. This file is for building on your own Mac or PC.

# Dialed – native iOS + Android setup (Capacitor)

What's in this folder:

```
dialed-app/
  package.json            scripts (copies Leaflet into www/ after install)
  capacitor.config.json   app id, name, Android bridge setting
  scripts/copy-vendor.js  copies Leaflet into www/vendor (no CDN at runtime)
  www/index.html          your Dialed app (same design and features)
  www/native.css          safe-area padding for notches / status bars
  www/tracker/            the GPS activity tracker (tracker.js + tracker.css)
  native/ios/             Info.plist additions + DialedHealthPlugin.swift (Apple Health)
  native/android/         AndroidManifest additions
```

You need: Node 20+, Xcode 16+ (Mac, for iOS; plugins install through Swift Package Manager), and Android Studio with SDK 34+ (for Android).

## 1. Install

```bash
cd dialed-app
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npm install @capacitor-community/background-geolocation @capacitor/geolocation \
  @capacitor/preferences @capacitor/filesystem @capacitor/share @capacitor/browser @capacitor/haptics \
  @capacitor-community/keep-awake @capacitor/app @capacitor/local-notifications
npm install leaflet
npm install @revenuecat/purchases-capacitor   # real App Store / Google Play subscriptions
npm install @supabase/supabase-js              # Compete, posts and AI scanning on your own backend
npm install @capacitor-community/in-app-review # the "Rate Dialed" prompt after a win
npm run vendor          # copies Leaflet into www/vendor/leaflet (also runs after every npm install)
```

## 2. Add the platforms

```bash
npx cap add ios
npx cap add android
npx cap sync
```

`npx cap sync` copies `www/` into both native projects and installs the plugins. Run it again **every time you change anything in `www/`** or add a plugin.

## 3. iOS config

1. `npx cap open ios`. This opens Xcode.
2. Open `ios/App/App/Info.plist` (right-click → Open As → Source Code) and paste in everything from `native/ios/Info.plist-additions.xml` inside the top-level `<dict>`.
3. In Xcode: **App target → Signing & Capabilities**:
   - Choose your Team.
   - Add **Background Modes** and tick **Location updates**. This adds the same `UIBackgroundModes → location` entry as the plist.
   - Optional: add **HealthKit**, then drag `native/ios/DialedHealthPlugin.swift` into `App/App` and follow the earlier `APPLE_HEALTH_SETUP.md`.
4. Plug in your iPhone, select it at the top, and press ▶ Run.

## 4. Android config

1. `npx cap open android`. This opens Android Studio.
2. Open `android/app/src/main/AndroidManifest.xml` and paste the `<uses-permission>` lines from `native/android/AndroidManifest-additions.xml` above `<application>`.
3. Add a white notification icon named `ic_stat_dialed`: **res → New → Image Asset → Notification Icons**. The plugin falls back to the app icon if you skip this.
4. In `android/variables.gradle`, make sure `minSdkVersion` is at least 23, and `compileSdkVersion` and `targetSdkVersion` are at least 34.
5. Plug in your phone with USB debugging on, then press ▶ Run.

## 5. capacitor.config.json (already done)

```json
{
  "appId": "com.dialedtracker.app",
  "appName": "Dialed",
  "webDir": "www",
  "backgroundColor": "#07080f",
  "ios": { "contentInset": "never" },
  "android": { "useLegacyBridge": true }
}
```

- `useLegacyBridge: true` is what the background-geolocation plugin recommends. Without it, Android can stop delivering locations about 5 minutes after the app goes to the background.
- Change `appId` to your own reverse-domain ID **before** your first store upload. You can't change it afterwards.

## Everyday commands

```bash
npx cap sync              # after editing www/
npx cap run ios           # build + run on a connected iPhone
npx cap run android       # build + run on a connected Android phone
npm run serve             # try the web version in a desktop browser at http://localhost:8080
```

## Release builds

- **iOS:** in Xcode choose **Product → Archive → Distribute App → App Store Connect**.
- **Android:** in Android Studio choose **Build → Generate Signed App Bundle** (.aab), then upload it to the Play Console.
- **Google Play:** apps that request `ACCESS_BACKGROUND_LOCATION` must fill in the location permissions declaration and show a demo video. Dialed records with a foreground service and a visible notification, so if Play rejects the request you can remove that permission and tracking still works.

## Things that changed from the claude.ai preview

- **Setup no longer resets on each new build.** The `BUILD` reset was only for previews; it's off in `www/index.html`.
- **The old demo run tracker is replaced** by the real tracker in `www/tracker/`, which uses real GPS, Leaflet and OpenStreetMap. The Train tab card works the same way: Record, this week's total, recent routes.
- **OpenStreetMap tiles:** the free `tile.openstreetmap.org` server is fine for development and testing, but its usage policy doesn't allow heavy app traffic. Before launch, switch the tile URL in `tracker.js` (search for `tile.openstreetmap.org`) to a hosted provider such as MapTiler, Stadia Maps or Thunderforest. Most have a free tier.

## Payments (RevenueCat)

1. Create the two subscriptions in App Store Connect and Google Play with the IDs `dialed_monthly` and `dialed_yearly`, and add a 3-day free trial as the introductory offer.
2. In RevenueCat, connect both stores and create an entitlement named `pro` that includes both products. Put them in the **current** offering as the Monthly and Annual packages.
3. In `www/index.html`, search for `RC={` and paste your RevenueCat public keys (`appl_…` for iOS, `goog_…` for Android).
4. Run `npx cap sync`. On the phone, the paywall's Continue button opens the real Apple or Google payment sheet. Settings has Manage subscription and Restore purchases.
5. Test with an Apple sandbox account and a Google license tester before release.

## App icon

`native/icons/dialed-icon-1024-light.png` (black D on white, the main icon) and `-dark.png` (white D on black, used in dark mode on iOS 18+) are full-bleed 1024×1024 icons; the build adds both automatically, the size the App Store needs; Apple rounds the corners itself. In Xcode drop it into **App/Assets.xcassets → AppIcon**. For Android use **res → New → Image Asset**.


## Daily goal reminders

Dialed schedules its evening check-in and optional morning kickoff on the phone itself with `@capacitor/local-notifications` (already in the install list). No server or push service is needed, and they arrive with the app closed. The evening one is only sent if goals are still unticked, and it is rescheduled every time a goal changes or the app opens. Android uses the `ic_stat_dialed` notification icon and the `POST_NOTIFICATIONS` permission already in the manifest additions.


## Store pages

When someone orders groceries item by item, each store page opens with `@capacitor/browser` as a sheet over Dialed, so they swipe it down to come back. In a web browser every item reuses one tab.
