# Apple Watch: one-time setup

The Dialed watch app (heart rate, distance, time and pause/resume/finish on your wrist) is built by Codemagic
together with the iPhone app. Until the steps below are done, Codemagic skips the watch app and the iPhone app
builds exactly as before (the build log says "Apple Watch app NOT included").

## 1. Create the watch App ID (Apple Developer website)
1. developer.apple.com → Account → Certificates, Identifiers & Profiles → Identifiers → **+**
2. App IDs → App → Continue
3. Description: `Dialed Watch` · Bundle ID (Explicit): `com.dialedtracker.app.watchkitapp`
4. Capabilities: tick **HealthKit** → Continue → Register

## 2. Create its App Store profile
1. Profiles → **+** → Distribution → **App Store Connect** → Continue
2. App ID: `com.dialedtracker.app.watchkitapp` → Continue
3. Pick the same distribution certificate the iPhone app uses (the one Codemagic created) → Continue
4. Name: `Dialed Watch App Store` → Generate

## 3. Give the profile to Codemagic
Codemagic → Team settings → codemagic.yaml settings → Code signing identities → iOS provisioning profiles →
**Fetch profiles** → select `Dialed Watch App Store` → Download selected.
(`bundle_identifier: com.dialedtracker.app` in codemagic.yaml also picks up `com.dialedtracker.app.*` profiles.)

## 4. Build
Start a new build. The log shows "Apple Watch app will be included". In TestFlight the watch app installs from
the Watch app on your iPhone (Available Apps → Dialed → Install), or automatically if you have
"Automatic App Install" on.

## Using it
Start a run, walk or ride on the iPhone. The watch opens Dialed automatically and shows heart rate,
distance, time and pace. Heart rate also appears at the top of the live screen on the iPhone and in the summary
(average and max). Pause / resume on either device; Finish on the watch asks to confirm.
Turn it off in Run settings → Apple Watch.

If a build ever fails because of the watch app, add the environment variable `WATCH_APP=0` to the
`dialed_config` group to build without it.
