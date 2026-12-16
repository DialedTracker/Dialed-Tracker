// DialedWatchApp.swift
// Dialed for Apple Watch: when you start a run, walk or ride on your iPhone, the watch
// opens a workout, measures your heart rate and sends it to the phone every few seconds.
// The phone stays in charge: pause, resume and finish on either device stay in sync.
import SwiftUI
import WatchKit
import HealthKit

@main
struct DialedWatchApp: App {
    @WKApplicationDelegateAdaptor(WatchAppDelegate.self) var appDelegate
    var body: some Scene {
        WindowGroup { WatchHome().environmentObject(WorkoutManager.shared) }
    }
}

final class WatchAppDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() { WorkoutManager.shared.activate() }
    // Called when the iPhone starts the workout with HKHealthStore.startWatchApp(with:)
    func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
        WorkoutManager.shared.activate()
        WorkoutManager.shared.start(configuration: workoutConfiguration)
    }
}
