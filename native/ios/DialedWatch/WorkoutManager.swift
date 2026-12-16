// WorkoutManager.swift
// Runs the HealthKit workout session on the watch and talks to the iPhone over WatchConnectivity.
import Foundation
import HealthKit
import WatchConnectivity

final class WorkoutManager: NSObject, ObservableObject {
    static let shared = WorkoutManager()

    let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var activated = false

    @Published var heartRate: Double = 0
    @Published var active = false
    @Published var paused = false
    @Published var activity = "run"
    // live numbers from the iPhone
    @Published var dist = "0.00"
    @Published var unit = "mi"
    @Published var time = "0:00"
    @Published var pace = "–"
    @Published var paceLabel = "Pace"

    func activate() {
        guard !activated, WCSession.isSupported() else { return }
        activated = true
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    private func requestAuthorization(_ done: @escaping () -> Void) {
        var read: Set<HKObjectType> = [HKObjectType.workoutType()]
        if let hr = HKObjectType.quantityType(forIdentifier: .heartRate) { read.insert(hr) }
        if let kcal = HKObjectType.quantityType(forIdentifier: .activeEnergyBurned) { read.insert(kcal) }
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        store.requestAuthorization(toShare: share, read: read) { _, _ in DispatchQueue.main.async { done() } }
    }

    func start(configuration: HKWorkoutConfiguration) {
        guard session == nil else { return }
        activity = configuration.activityType == .cycling ? "bike" : configuration.activityType == .walking ? "walk" : "run"
        requestAuthorization {
            do {
                let s = try HKWorkoutSession(healthStore: self.store, configuration: configuration)
                let b = s.associatedWorkoutBuilder()
                b.dataSource = HKLiveWorkoutDataSource(healthStore: self.store, workoutConfiguration: configuration)
                s.delegate = self
                b.delegate = self
                self.session = s
                self.builder = b
                let now = Date()
                s.startActivity(with: now)
                b.beginCollection(withStart: now) { _, _ in }
                self.active = true
                self.paused = false
                self.send(["state": "started"], queue: true)
            } catch {
                self.send(["state": "error"], queue: true)
            }
        }
    }

    func pause() { session?.pause() }
    func resume() { session?.resume() }

    func end() {
        guard let s = session else { reset(); return }
        s.end()
        builder?.endCollection(withEnd: Date()) { [weak self] _, _ in
            // The iPhone saves the activity (with its GPS route) to Apple Health,
            // so the watch copy is discarded to avoid a duplicate workout.
            self?.builder?.discardWorkout()
            DispatchQueue.main.async { self?.reset() }
        }
    }

    private func reset() {
        session = nil
        builder = nil
        active = false
        paused = false
        heartRate = 0
    }

    /// Buttons on the watch ask the iPhone; the iPhone answers with the same command, so both stay in step.
    func ask(_ cmd: String) { send(["cmd": cmd], queue: true) }

    private func send(_ message: [String: Any], queue: Bool) {
        let s = WCSession.default
        guard WCSession.isSupported(), s.activationState == .activated else { return }
        if s.isReachable {
            s.sendMessage(message, replyHandler: nil) { _ in if queue { s.transferUserInfo(message) } }
        } else if queue {
            s.transferUserInfo(message)
        }
    }

    fileprivate func handle(_ m: [String: Any]) {
        DispatchQueue.main.async {
            if let v = m["dist"] as? String { self.dist = v }
            if let v = m["unit"] as? String { self.unit = v }
            if let v = m["time"] as? String { self.time = v }
            if let v = m["pace"] as? String { self.pace = v }
            if let v = m["paceLbl"] as? String { self.paceLabel = v }
            if let c = m["cmd"] as? String {
                switch c {
                case "pause": self.pause()
                case "resume": self.resume()
                case "end": self.end()
                default: break
                }
            }
        }
    }
}

extension WorkoutManager: HKWorkoutSessionDelegate {
    func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {
        DispatchQueue.main.async { self.paused = (toState == .paused) }
    }
    func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {}
}

extension WorkoutManager: HKLiveWorkoutBuilderDelegate {
    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
    func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        guard let hrType = HKObjectType.quantityType(forIdentifier: .heartRate),
              collectedTypes.contains(hrType),
              let q = workoutBuilder.statistics(for: hrType)?.mostRecentQuantity() else { return }
        let bpm = q.doubleValue(for: HKUnit.count().unitDivided(by: HKUnit.minute()))
        DispatchQueue.main.async { self.heartRate = bpm }
        send(["hr": bpm], queue: false)
    }
}

extension WorkoutManager: WCSessionDelegate {
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { handle(message) }
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { handle(applicationContext) }
    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) { handle(userInfo) }
}
