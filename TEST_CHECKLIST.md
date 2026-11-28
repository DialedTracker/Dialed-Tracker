# Real-phone test checklist (GPS doesn't work properly in simulators)

Test outside, with a clear view of the sky. Run every item on **one iPhone and one Android phone**.

## Permissions
- [ ] First tap on **Record** shows the Dialed "Map your route" screen *before* the system prompt.
- [ ] Android 13+: the "Live stats on your lock screen" screen appears before the notification prompt.
- [ ] Deny location → the "Location is off" screen shows steps, and **Open Settings** opens Dialed's settings page.
- [ ] Allow it in Settings, come back, tap Record → the recorder opens.

## Before starting
- [ ] The GPS indicator goes from "Searching…" to **Good/Strong GPS** within about 30 s outside.
- [ ] Run / Bike / Walk selector works; Bike shows **speed** (mph/km·h), Run and Walk show **pace**.
- [ ] Miles/Kilometres toggle and Auto-pause on/off are remembered after closing the app.

## Recording
- [ ] **START** gives a strong vibration; the route draws live as a thick line in the app color, with a pulsing dot and a green start marker.
- [ ] Pinch-zoom and pan work while recording. After panning, the **re-center** button appears and snaps back to you.
- [ ] The screen stays on while the recorder is open.
- [ ] Distance after a known 1 mi / 1 km loop is within about 2%.
- [ ] Splits: a light vibration at each mile/km, and "Last split" updates.
- [ ] Auto-pause: stand still for about 10 s → "Auto-paused"; start moving → it resumes by itself.
- [ ] **Pause / Resume** work; the route doesn't draw a straight line across the paused gap.

## Background (the most important part)
- [ ] **Lock the screen** for 10+ minutes while moving → unlock: the route is complete with no straight-line shortcuts.
- [ ] Switch to Spotify or Maps for 5+ minutes → come back: the route is complete.
- [ ] iOS: the blue location pill or arrow shows in the status bar while recording.
- [ ] Android: the notification shows "Run in progress – X mi – mm:ss" and updates about every 30 s. ⚠️ This live-updating text needs checking on your phone; if it doesn't refresh, tracking still works.
- [ ] Android: Settings → Apps → Dialed → Battery → **Unrestricted**, then retest on Samsung, Xiaomi or OnePlus phones, which kill background apps aggressively.

## Crash safety
- [ ] During a run, swipe the app away (force quit), reopen → "Run restored" and the full route is redrawn.
- [ ] Turn the phone off and on mid-run, reopen → the activity is restored.
- [ ] Reopen after finishing but before saving → the summary is still there.

## Finish, summary and history
- [ ] **Finish** asks to confirm; **Discard** asks to confirm.
- [ ] The summary shows the route map with start and finish markers, all stats, a splits table and a pace or speed chart.
- [ ] Rename → Save → the activity appears in the Train tab card and in **All activities** with a route preview.
- [ ] Open a past activity → rename it → Done; delete it (with confirmation).
- [ ] **Export GPX** → share sheet → save to Files or Drive → upload to Strava (strava.com → Upload activity) and to Garmin Connect; the route and times match.
- [ ] A run of 0.5 mi or more ticks the daily workout goal and shows in Compete; with Health linked, it appears in Apple Health.

## Battery and polish
- [ ] Close the recorder without starting → GPS indicator in the status bar turns off within a few seconds.
- [ ] After **Save**, location stops completely: no notification on Android, no location arrow on iOS.
- [ ] A 1-hour run uses a reasonable amount of battery. Strava-like apps typically use about 5–10% an hour.
- [ ] Nothing hides under the notch, Dynamic Island or home bar.
- [ ] Rest of the app works as before: setup, food scanner, meal prep, workouts, Compete.
