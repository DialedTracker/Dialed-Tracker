// MainViewController.swift
// Registers Dialed's own plugins (Apple Health, Live Activity, Apple Watch) with Capacitor.
// setup-native.js copies this into the iOS project and points Main.storyboard at it.
import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DialedHealthPlugin())
        bridge?.registerPluginInstance(DialedLivePlugin())
        bridge?.registerPluginInstance(DialedWatchPlugin())
    }
}
