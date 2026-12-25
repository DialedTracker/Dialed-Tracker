// DialedLivePlugin.swift
// Lets the web app start, update, finish and end the Live Activity (Lock Screen + Dynamic Island)
// for a workout or a run, and passes Lock Screen / Dynamic Island button taps back to JavaScript.
// JS: Capacitor.Plugins.DialedLive.sync({...}) / .finish({...}) / .end() / .pending()
//     DialedLive.addListener('action', ({a, t}) => ...)

import Foundation
import Capacitor
import ActivityKit
import UIKit

@objc(DialedLivePlugin)
public class DialedLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DialedLivePlugin"
    public let jsName = "DialedLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "supported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise)
    ]

    private var observer: NSObjectProtocol?

    public override func load() {
        if #available(iOS 16.2, *) {
            observer = NotificationCenter.default.addObserver(forName: DialedLiveActions.note, object: nil, queue: .main) { [weak self] n in
                guard let self = self, let info = n.userInfo else { return }
                // The web app handles it now, so it doesn't need replaying from the queue.
                if let a = info["a"] as? String, let t = info["t"] as? Double {
                    var q = UserDefaults.standard.array(forKey: DialedLiveActions.pendingKey) as? [[String: Any]] ?? []
                    q.removeAll { ($0["a"] as? String) == a && ($0["t"] as? Double) == t }
                    UserDefaults.standard.set(q, forKey: DialedLiveActions.pendingKey)
                    self.notifyListeners("action", data: ["a": a, "t": t])
                }
            }
        }
    }

    deinit { if let o = observer { NotificationCenter.default.removeObserver(o) } }

    @objc func supported(_ call: CAPPluginCall) {
        if #available(iOS 16.2, *) {
            call.resolve(["supported": ActivityAuthorizationInfo().areActivitiesEnabled,
                          "buttons": ProcessInfo.processInfo.isOperatingSystemAtLeast(OperatingSystemVersion(majorVersion: 17, minorVersion: 0, patchVersion: 0))])
        } else {
            call.resolve(["supported": false, "buttons": false])
        }
    }

    /// For the in-app "Test Lock Screen timer" check
    @objc func status(_ call: CAPPluginCall) {
        var out: [String: Any] = [
            "ios": UIDevice.current.systemVersion,
            "plistKey": (Bundle.main.object(forInfoDictionaryKey: "NSSupportsLiveActivities") as? Bool) ?? false,
            "extension": FileManager.default.fileExists(atPath: Bundle.main.bundlePath + "/PlugIns/DialedLive.appex")
        ]
        if #available(iOS 16.2, *) {
            out["enabled"] = ActivityAuthorizationInfo().areActivitiesEnabled
            out["running"] = Activity<DialedActivityAttributes>.activities.count
            out["states"] = Activity<DialedActivityAttributes>.activities.map { "\($0.activityState)" }
        } else {
            out["enabled"] = false
        }
        call.resolve(out)
    }

    /// Button taps that happened while the web app was asleep. Returned once, oldest first.
    @objc func pending(_ call: CAPPluginCall) {
        let q = UserDefaults.standard.array(forKey: "dialed.live.pending") as? [[String: Any]] ?? []
        UserDefaults.standard.removeObject(forKey: "dialed.live.pending")
        call.resolve(["items": q])
    }

    @available(iOS 16.2, *)
    private func state(_ call: CAPPluginCall) -> DialedActivityAttributes.ContentState {
        func i(_ k: String) -> Int? { call.getInt(k) ?? call.getDouble(k).map { Int($0) } }
        return DialedActivityAttributes.ContentState(
            mode: call.getString("mode") ?? "workout",
            title: call.getString("title") ?? "DIALED",
            detail: call.getString("detail") ?? "",
            clockStart: call.getDouble("clockStart"),
            clockText: call.getString("clockText") ?? "0:00",
            countdownEnd: call.getDouble("countdownEnd"),
            countdownLabel: call.getString("countdownLabel") ?? "",
            distance: call.getString("distance") ?? "",
            unit: call.getString("unit") ?? "mi",
            paused: call.getBool("paused") ?? false,
            accent: call.getString("accent") ?? "#FFFFFF",
            phase: call.getString("phase"),
            exercise: call.getString("exercise"),
            setText: call.getString("setText"),
            target: call.getString("target"),
            nextExercise: call.getString("nextExercise"),
            nextSetText: call.getString("nextSetText"),
            nextTarget: call.getString("nextTarget"),
            restSecs: call.getDouble("restSecs"),
            lastSet: call.getBool("lastSet"),
            countdownStart: call.getDouble("countdownStart"),
            setsDone: i("setsDone"),
            setsTotal: i("setsTotal"),
            pace: call.getString("pace"),
            paceUnit: call.getString("paceUnit"),
            paceLabel: call.getString("paceLabel"),
            accent2: call.getString("accent2"),
            summary: call.getString("summary")
        )
    }

    @objc func sync(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["ok": false]); return }
        let st = state(call)
        let kind = st.mode == "workout" ? "workout" : "run"
        Task {
            // Anything else showing (another kind, or a finished card) makes way for the live session.
            for a in Activity<DialedActivityAttributes>.activities where a.attributes.kind != kind || a.activityState != .active {
                await a.end(nil, dismissalPolicy: .immediate)
            }
            let content = ActivityContent(state: st, staleDate: nil, relevanceScore: 100)
            if let a = Activity<DialedActivityAttributes>.activities.first(where: { $0.attributes.kind == kind && $0.activityState == .active }) {
                await a.update(content)
                call.resolve(["ok": true])
                return
            }
            guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["ok": false]); return }
            do {
                _ = try Activity<DialedActivityAttributes>.request(
                    attributes: DialedActivityAttributes(kind: kind), content: content, pushType: nil)
                call.resolve(["ok": true])
            } catch {
                call.resolve(["ok": false, "error": error.localizedDescription])
            }
        }
    }

    /// Ends the session with a completion card that stays on the Lock Screen for a few minutes.
    @objc func finish(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        var st = state(call)
        st.phase = "done"; st.countdownEnd = nil; st.countdownStart = nil; st.clockStart = nil
        let keep = max(30, min(15 * 60, call.getDouble("keepSecs") ?? 240))
        Task {
            let content = ActivityContent(state: st, staleDate: nil)
            let list = Activity<DialedActivityAttributes>.activities
            if list.isEmpty {
                call.resolve(["ok": false]); return
            }
            for a in list {
                if a.activityState == .active { await a.end(content, dismissalPolicy: .after(Date().addingTimeInterval(keep))) }
                else { await a.end(nil, dismissalPolicy: .immediate) }
            }
            call.resolve(["ok": true])
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task {
            for a in Activity<DialedActivityAttributes>.activities {
                await a.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
    }
}
