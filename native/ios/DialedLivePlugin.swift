// DialedLivePlugin.swift
// Lets the web app start, update and end the Live Activity (Lock Screen + Dynamic Island)
// for a workout or a run. JS: Capacitor.Plugins.DialedLive.sync({...}) / .end()

import Foundation
import Capacitor
import ActivityKit

@objc(DialedLivePlugin)
public class DialedLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DialedLivePlugin"
    public let jsName = "DialedLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "supported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]

    @objc func supported(_ call: CAPPluginCall) {
        if #available(iOS 16.2, *) {
            call.resolve(["supported": ActivityAuthorizationInfo().areActivitiesEnabled])
        } else {
            call.resolve(["supported": false])
        }
    }

    @objc func sync(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["ok": false]); return }
        let st = DialedActivityAttributes.ContentState(
            mode: call.getString("mode") ?? "workout",
            title: call.getString("title") ?? "Dialed",
            detail: call.getString("detail") ?? "",
            clockStart: call.getDouble("clockStart"),
            clockText: call.getString("clockText") ?? "0:00",
            countdownEnd: call.getDouble("countdownEnd"),
            countdownLabel: call.getString("countdownLabel") ?? "",
            distance: call.getString("distance") ?? "",
            unit: call.getString("unit") ?? "mi",
            paused: call.getBool("paused") ?? false,
            accent: call.getString("accent") ?? "#2563eb"
        )
        let kind = st.mode
        Task {
            // Different kind (run vs workout) running? End it first.
            for a in Activity<DialedActivityAttributes>.activities where a.attributes.kind != kind {
                await a.end(nil, dismissalPolicy: .immediate)
            }
            let content = ActivityContent(state: st, staleDate: nil)
            if let a = Activity<DialedActivityAttributes>.activities.first(where: { $0.attributes.kind == kind }) {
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
