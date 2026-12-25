// DialedActivityIntents.swift
// Buttons on the Lock Screen and in the expanded Dynamic Island (iOS 17+).
// Compiled into both the app and the DialedLive extension; iOS runs perform() in the app.
//
// What a tap does:
//  1. Updates the Live Activity straight away, so the button feels instant even when the app is asleep.
//  2. Queues the action for the web app (UserDefaults) and posts a notification. DialedLivePlugin
//     passes it to JavaScript when the app is awake; otherwise the app picks it up on next launch,
//     using the tap's timestamp, so rest timers stay accurate.

import Foundation
import ActivityKit
import AppIntents

@available(iOS 17.0, *)
public struct DialedLiveActionIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "DIALED session control"
    public static var description = IntentDescription("Controls the active DIALED workout or run.")
    public static var isDiscoverable: Bool = false
    public static var openAppWhenRun: Bool = false

    /// "complete", "add", "skip", "pause" or "resume"
    @Parameter(title: "Action") public var action: String

    public init() { self.action = "" }
    public init(action: String) { self.action = action }

    public func perform() async throws -> some IntentResult {
        await DialedLiveActions.apply(action)
        return .result()
    }
}

@available(iOS 16.2, *)
public enum DialedLiveActions {
    public static let pendingKey = "dialed.live.pending"
    public static let note = Notification.Name("DialedLiveAction")

    private static func clock(_ s: Double) -> String {
        let t = max(0, Int(s.rounded())), h = t / 3600, m = (t % 3600) / 60, x = t % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, x) : String(format: "%d:%02d", m, x)
    }
    private static func seconds(_ txt: String) -> Double {
        let p = txt.split(separator: ":").compactMap { Double($0) }
        return p.reduce(0) { $0 * 60 + $1 }
    }

    public static func apply(_ action: String) async {
        let now = Date().timeIntervalSince1970
        let item: [String: Any] = ["a": action, "t": now * 1000]
        var q = UserDefaults.standard.array(forKey: pendingKey) as? [[String: Any]] ?? []
        q.append(item)
        UserDefaults.standard.set(Array(q.suffix(20)), forKey: pendingKey)
        await MainActor.run { NotificationCenter.default.post(name: note, object: nil, userInfo: item) }

        guard let act = Activity<DialedActivityAttributes>.activities.first(where: { $0.activityState == .active }) else { return }
        var st = act.content.state
        switch action {
        case "add":
            if let e = st.countdownEnd { st.countdownEnd = max(e, now) + 15 }
        case "skip":
            st.phase = "work"; st.countdownEnd = nil; st.countdownStart = nil; st.countdownLabel = st.setText ?? ""
        case "complete":
            st.setsDone = (st.setsDone ?? 0) + 1
            if st.lastSet == true {
                st.phase = "done"; st.countdownEnd = nil; st.countdownStart = nil
                st.summary = "Every set is in. Open DIALED for your summary."
            } else {
                let r = max(15, st.restSecs ?? 90)
                st.phase = "rest"; st.countdownStart = now; st.countdownEnd = now + r; st.countdownLabel = "Rest"
                st.exercise = st.nextExercise ?? st.exercise; st.setText = st.nextSetText ?? st.setText; st.target = st.nextTarget ?? st.target
                st.lastSet = nil; st.nextExercise = nil; st.nextSetText = nil; st.nextTarget = nil
            }
        case "pause":
            if let s = st.clockStart { st.clockText = clock(now - s); st.clockStart = nil }
            st.paused = true
        case "resume":
            st.clockStart = now - seconds(st.clockText); st.paused = false
        default: return
        }
        await act.update(ActivityContent(state: st, staleDate: nil))
    }
}
