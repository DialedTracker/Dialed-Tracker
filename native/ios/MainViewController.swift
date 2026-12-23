// MainViewController.swift
// Registers Dialed's own plugins (Apple Health, Live Activity, Apple Watch, Meta ads measurement, QR scanner) with Capacitor.
// setup-native.js copies this into the iOS project and points Main.storyboard at it.
// They are also listed in capacitor.config.json, so skip any Capacitor already loaded.
import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        guard let b = bridge else { return }
        if b.plugin(withName: "DialedHealthPlugin") == nil { b.registerPluginInstance(DialedHealthPlugin()) }
        if b.plugin(withName: "DialedLivePlugin") == nil { b.registerPluginInstance(DialedLivePlugin()) }
        if b.plugin(withName: "DialedWatchPlugin") == nil { b.registerPluginInstance(DialedWatchPlugin()) }
        if b.plugin(withName: "DialedMetaPlugin") == nil { b.registerPluginInstance(DialedMetaPlugin()) }
        if b.plugin(withName: "DialedScanPlugin") == nil { b.registerPluginInstance(DialedScanPlugin()) }
        if b.plugin(withName: "DialedApplePlugin") == nil { b.registerPluginInstance(DialedApplePlugin()) }
    }
}
