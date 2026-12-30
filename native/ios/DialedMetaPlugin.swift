// DialedMetaPlugin.swift
// Meta (Facebook) SDK bridge for DIALED, used to measure Meta ad campaigns.
// The web app calls these through Capacitor.Plugins.DialedMeta.
//
// The Meta SDK is only linked when DIALED_META_APP_ID and DIALED_META_CLIENT_TOKEN are set
// in Codemagic (setup-native.js + ios-project.rb). Without them this file still compiles
// and every method answers { enabled: false }, so builds never break.
//
// Purchases and trials are NOT logged here: RevenueCat sends those to Meta (Conversions API),
// so logging them here too would count them twice.

import Foundation
import Capacitor
import AppTrackingTransparency
#if canImport(FacebookCore)
import FacebookCore
#endif

@objc(DialedMetaPlugin)
public class DialedMetaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DialedMetaPlugin"
    public let jsName = "DialedMeta"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestTracking", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "logEvent", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "diagnose", returnType: CAPPluginReturnPromise)
    ]

    private var enabled: Bool {
        #if canImport(FacebookCore)
        return Bundle.main.object(forInfoDictionaryKey: "FacebookAppID") != nil
        #else
        return false
        #endif
    }

    // The tracking prompt crashes the app if its text is missing from Info.plist, so check first.
    private var canAskTracking: Bool {
        Bundle.main.object(forInfoDictionaryKey: "NSUserTrackingUsageDescription") != nil
    }

    override public func load() {
        #if canImport(FacebookCore)
        guard enabled else { return }
        DispatchQueue.main.async {
            ApplicationDelegate.shared.application(UIApplication.shared, didFinishLaunchingWithOptions: nil)
            // The SDK starts here, after iOS has already sent "app became active", so the SDK's own
            // automatic open event misses this launch. Log it once now; later returns to the app are
            // caught by the SDK itself, since it is listening by then.
            if UIApplication.shared.applicationState == .active {
                AppEvents.shared.activateApp()
            }
        }
        #endif
    }

    private func trackingName() -> String {
        switch ATTrackingManager.trackingAuthorizationStatus {
        case .authorized: return "authorized"
        case .denied: return "denied"
        case .restricted: return "restricted"
        default: return "notDetermined"
        }
    }

    private func anonId() -> String {
        #if canImport(FacebookCore)
        return enabled ? AppEvents.shared.anonymousID : ""
        #else
        return ""
        #endif
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["enabled": enabled, "tracking": trackingName(), "anonId": anonId()])
    }

    // Shows Apple's "Allow DIALED to track your activity…" prompt once. Never asks again after an answer.
    @objc func requestTracking(_ call: CAPPluginCall) {
        guard enabled, canAskTracking else { call.resolve(["enabled": enabled, "tracking": trackingName(), "anonId": anonId()]); return }
        guard ATTrackingManager.trackingAuthorizationStatus == .notDetermined else {
            call.resolve(["enabled": true, "tracking": trackingName(), "anonId": anonId()]); return
        }
        DispatchQueue.main.async {
            ATTrackingManager.requestTrackingAuthorization { _ in
                DispatchQueue.main.async {
                    call.resolve(["enabled": true, "tracking": self.trackingName(), "anonId": self.anonId()])
                }
            }
        }
    }

    // Standard Meta event names, e.g. fb_mobile_complete_registration.
    @objc func logEvent(_ call: CAPPluginCall) {
        #if canImport(FacebookCore)
        guard enabled, let name = call.getString("name"), !name.isEmpty else { call.resolve(["logged": false]); return }
        var params: [AppEvents.ParameterName: Any] = [:]
        for (k, v) in call.getObject("params") ?? [:] {
            if let s = v as? String { params[AppEvents.ParameterName(k)] = s }
            else if let n = v as? NSNumber { params[AppEvents.ParameterName(k)] = n }
        }
        DispatchQueue.main.async {
            AppEvents.shared.logEvent(AppEvents.Name(name), parameters: params)
            call.resolve(["logged": true])
        }
        #else
        call.resolve(["logged": false])
        #endif
    }

    // Owner-only check: is the SDK in this build, are the keys present, and does Meta accept them?
    // Asks Meta for the app's own public name using the same app ID + client token the SDK uses for events.
    // Returns no keys or identifiers, only yes/no answers and Meta's error text.
    @objc func diagnose(_ call: CAPPluginCall) {
        var out: [String: Any] = [
            "sdkInBuild": false,
            "appIdInApp": Bundle.main.object(forInfoDictionaryKey: "FacebookAppID") != nil,
            "clientTokenInApp": Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") != nil,
            "autoLog": (Bundle.main.object(forInfoDictionaryKey: "FacebookAutoLogAppEventsEnabled") as? Bool) ?? false,
            "tracking": trackingName()
        ]
        #if canImport(FacebookCore)
        out["sdkInBuild"] = true
        guard let appId = Bundle.main.object(forInfoDictionaryKey: "FacebookAppID") as? String,
              let token = Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") as? String else {
            out["meta"] = "keys missing from the app"; call.resolve(out); return
        }
        out["appIdMatches"] = (appId == "1656653035513333")
        DispatchQueue.main.async {
            AppEvents.shared.flush()
            let req = GraphRequest(graphPath: appId, parameters: ["fields": "name"], tokenString: "\(appId)|\(token)", version: nil, httpMethod: .get)
            req.start { _, result, error in
                if let error = error {
                    out["meta"] = "rejected"
                    out["metaError"] = (error as NSError).userInfo["com.facebook.sdk:FBSDKGraphRequestErrorGraphErrorMessageKey"] as? String ?? error.localizedDescription
                } else {
                    out["meta"] = "accepted"
                    out["metaApp"] = (result as? [String: Any])?["name"] as? String ?? ""
                }
                call.resolve(out)
            }
        }
        #else
        out["meta"] = "Meta SDK not in this build"
        call.resolve(out)
        #endif
    }
}
