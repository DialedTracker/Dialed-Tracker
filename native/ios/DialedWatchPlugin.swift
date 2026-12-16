// DialedWatchPlugin.swift
// iPhone side of Dialed for Apple Watch (Capacitor plugin "DialedWatch").
//   start({type})   opens the Dialed watch app with a running / walking / cycling workout
//   update({...})   sends live distance, time and pace to the watch screen
//   command({cmd})  pause | resume | end on the watch
// Events: "heartRate" {bpm}, "command" {cmd} (buttons pressed on the watch), "watchState" {state}
import Foundation
import Capacitor
import HealthKit
import WatchConnectivity

@objc(DialedWatchPlugin)
public class DialedWatchPlugin: CAPPlugin, CAPBridgedPlugin, WCSessionDelegate {
    public let identifier = "DialedWatchPlugin"
    public let jsName = "DialedWatch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "command", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()

    override public func load() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    @objc func status(_ call: CAPPluginCall) {
        guard WCSession.isSupported() else { call.resolve(["supported": false, "paired": false, "installed": false, "reachable": false]); return }
        let s = WCSession.default
        call.resolve(["supported": true, "paired": s.isPaired, "installed": s.isWatchAppInstalled, "reachable": s.isReachable])
    }

    @objc func start(_ call: CAPPluginCall) {
        let type = call.getString("type") ?? "run"
        guard HKHealthStore.isHealthDataAvailable(), WCSession.isSupported() else { call.resolve(["started": false, "reason": "unsupported"]); return }
        let s = WCSession.default
        guard s.isPaired, s.isWatchAppInstalled else { call.resolve(["started": false, "reason": "no-watch"]); return }
        let cfg = HKWorkoutConfiguration()
        cfg.activityType = type == "bike" ? .cycling : type == "walk" ? .walking : .running
        cfg.locationType = .outdoor
        var read: Set<HKObjectType> = [HKObjectType.workoutType()]
        if let hr = HKObjectType.quantityType(forIdentifier: .heartRate) { read.insert(hr) }
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        store.requestAuthorization(toShare: share, read: read) { _, _ in
            self.store.startWatchApp(with: cfg) { ok, err in
                call.resolve(["started": ok, "reason": err?.localizedDescription ?? ""])
            }
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        var m: [String: Any] = [:]
        for k in ["dist", "unit", "time", "pace", "paceLbl", "state", "type"] {
            if let v = call.getString(k) { m[k] = v }
        }
        send(m, queue: false)
        call.resolve()
    }

    @objc func command(_ call: CAPPluginCall) {
        send(["cmd": call.getString("cmd") ?? ""], queue: true)
        call.resolve()
    }

    private func send(_ m: [String: Any], queue: Bool) {
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        if s.isReachable {
            s.sendMessage(m, replyHandler: nil) { _ in if queue { s.transferUserInfo(m) } }
        } else if queue {
            s.transferUserInfo(m)
        } else {
            try? s.updateApplicationContext(m)
        }
    }

    private func handle(_ m: [String: Any]) {
        DispatchQueue.main.async {
            if let hr = m["hr"] as? Double { self.notifyListeners("heartRate", data: ["bpm": hr]) }
            if let c = m["cmd"] as? String { self.notifyListeners("command", data: ["cmd": c]) }
            if let st = m["state"] as? String { self.notifyListeners("watchState", data: ["state": st]) }
        }
    }

    // MARK: WCSessionDelegate
    public func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
    public func sessionDidBecomeInactive(_ session: WCSession) {}
    public func sessionDidDeactivate(_ session: WCSession) { WCSession.default.activate() }
    public func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { handle(message) }
    public func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) { handle(userInfo) }
}
