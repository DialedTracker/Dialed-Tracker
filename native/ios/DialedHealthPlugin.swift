// DialedHealthPlugin.swift
// Apple Health (HealthKit) bridge for the Dialed iPhone app (Capacitor).
// The web app calls these through Capacitor.Plugins.DialedHealth.
//
// Writes: food (calories, protein, carbs, fat), workouts (strength + runs with distance
//         and GPS route), body weight.
// Reads:  today's steps, last night's sleep, latest body weight.

import Foundation
import Capacitor
import HealthKit
import CoreLocation

@objc(DialedHealthPlugin)
public class DialedHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DialedHealthPlugin"
    public let jsName = "DialedHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveFood", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteSample", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWeight", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readToday", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private let iso: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    private func date(_ s: String?) -> Date {
        guard let s = s else { return Date() }
        return iso.date(from: s) ?? ISO8601DateFormatter().date(from: s) ?? Date()
    }

    private func q(_ id: HKQuantityTypeIdentifier) -> HKQuantityType { HKQuantityType.quantityType(forIdentifier: id)! }

    private var writeTypes: Set<HKSampleType> {
        [q(.dietaryEnergyConsumed), q(.dietaryProtein), q(.dietaryCarbohydrates), q(.dietaryFatTotal),
         q(.bodyMass), q(.activeEnergyBurned), q(.distanceWalkingRunning), q(.distanceCycling),
         HKObjectType.workoutType(), HKSeriesType.workoutRoute()]
        // No food correlation type here: iOS crashes if an app asks to share a correlation type.
        // Saving a meal correlation only needs the four nutrient types above.
    }
    private var readTypes: Set<HKObjectType> {
        [q(.stepCount), q(.bodyMass), HKObjectType.categoryType(forIdentifier: .sleepAnalysis)!]
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.reject("Health data is not available on this device"); return }
        store.requestAuthorization(toShare: writeTypes, read: readTypes) { ok, err in
            if let err = err { call.reject(err.localizedDescription); return }
            call.resolve(["granted": ok])
        }
    }

    // One meal = one HKCorrelation(.food) holding the four nutrient samples.
    @objc func saveFood(_ call: CAPPluginCall) {
        let when = date(call.getString("date"))
        let meta: [String: Any] = [HKMetadataKeyFoodType: call.getString("name") ?? "Meal"]
        var samples = Set<HKSample>()
        func add(_ id: HKQuantityTypeIdentifier, _ v: Double, _ unit: HKUnit) {
            guard v > 0 else { return }
            samples.insert(HKQuantitySample(type: q(id), quantity: HKQuantity(unit: unit, doubleValue: v), start: when, end: when, metadata: meta))
        }
        add(.dietaryEnergyConsumed, call.getDouble("kcal") ?? 0, .kilocalorie())
        add(.dietaryProtein, call.getDouble("protein") ?? 0, .gram())
        add(.dietaryCarbohydrates, call.getDouble("carbs") ?? 0, .gram())
        add(.dietaryFatTotal, call.getDouble("fat") ?? 0, .gram())
        guard !samples.isEmpty else { call.resolve([:]); return }
        let food = HKCorrelation(type: HKCorrelationType.correlationType(forIdentifier: .food)!, start: when, end: when, objects: samples, metadata: meta)
        store.save(food) { ok, err in
            if let err = err { call.reject(err.localizedDescription); return }
            call.resolve(["uuid": food.uuid.uuidString])
        }
    }

    // Removes a meal (correlation + its nutrient samples) or any sample Dialed wrote.
    @objc func deleteSample(_ call: CAPPluginCall) {
        guard let s = call.getString("uuid"), let id = UUID(uuidString: s) else { call.resolve(); return }
        let types: [HKSampleType] = [HKCorrelationType.correlationType(forIdentifier: .food)!, HKObjectType.workoutType(), q(.bodyMass)]
        let group = DispatchGroup()
        for t in types {
            group.enter()
            let query = HKSampleQuery(sampleType: t, predicate: HKQuery.predicateForObject(with: id), limit: 1, sortDescriptors: nil) { [weak self] _, results, _ in
                guard let self = self, let obj = results?.first else { group.leave(); return }
                var objs: [HKObject] = [obj]
                if let c = obj as? HKCorrelation { objs.append(contentsOf: Array(c.objects)) }
                self.store.delete(objs) { _, _ in group.leave() }
            }
            store.execute(query)
        }
        group.notify(queue: .main) { call.resolve() }
    }

    @objc func saveWorkout(_ call: CAPPluginCall) {
        let start = date(call.getString("start")), end = date(call.getString("end"))
        let kind = call.getString("type") ?? "strength"
        let isRun = ["run", "bike", "walk"].contains(kind)   // GPS activities
        let config = HKWorkoutConfiguration()
        config.activityType = kind == "run" ? .running : kind == "bike" ? .cycling : kind == "walk" ? .walking : .traditionalStrengthTraining
        config.locationType = isRun ? .outdoor : .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        let meters = call.getDouble("meters") ?? 0
        builder.beginCollection(withStart: start) { [weak self] _, err in
            guard let self = self else { return }
            if let err = err { call.reject(err.localizedDescription); return }
            var samples: [HKSample] = []
            if isRun && meters > 0 {
                let distType: HKQuantityTypeIdentifier = kind == "bike" ? .distanceCycling : .distanceWalkingRunning
                samples.append(HKQuantitySample(type: self.q(distType), quantity: HKQuantity(unit: .meter(), doubleValue: meters), start: start, end: end))
            }
            let finish = {
                builder.endCollection(withEnd: end) { _, _ in
                    builder.finishWorkout { workout, err in
                        if let err = err { call.reject(err.localizedDescription); return }
                        guard let workout = workout else { call.resolve([:]); return }
                        self.saveRoute(call.getArray("route") as? [[Double]], workout: workout, start: start, end: end) {
                            call.resolve(["uuid": workout.uuid.uuidString])
                        }
                    }
                }
            }
            if samples.isEmpty { finish() } else { builder.add(samples) { _, _ in finish() } }
        }
    }

    // Route points arrive as [[lat, lon], ...]; timestamps are spread evenly across the run.
    private func saveRoute(_ pts: [[Double]]?, workout: HKWorkout, start: Date, end: Date, done: @escaping () -> Void) {
        guard let pts = pts, pts.count > 1 else { done(); return }
        let step = end.timeIntervalSince(start) / Double(pts.count - 1)
        let locs = pts.enumerated().compactMap { (i, p) -> CLLocation? in
            guard p.count >= 2 else { return nil }
            return CLLocation(coordinate: CLLocationCoordinate2D(latitude: p[0], longitude: p[1]), altitude: 0, horizontalAccuracy: 10, verticalAccuracy: -1, timestamp: start.addingTimeInterval(Double(i) * step))
        }
        let rb = HKWorkoutRouteBuilder(healthStore: store, device: .local())
        rb.insertRouteData(locs) { _, _ in rb.finishRoute(with: workout, metadata: nil) { _, _ in done() } }
    }

    @objc func saveWeight(_ call: CAPPluginCall) {
        guard let lb = call.getDouble("lb"), lb > 0 else { call.resolve(); return }
        let when = date(call.getString("date"))
        let s = HKQuantitySample(type: q(.bodyMass), quantity: HKQuantity(unit: .pound(), doubleValue: lb), start: when, end: when)
        store.save(s) { _, err in
            if let err = err { call.reject(err.localizedDescription); return }
            call.resolve(["uuid": s.uuid.uuidString])
        }
    }

    @objc func readToday(_ call: CAPPluginCall) {
        let cal = Calendar.current, now = Date(), dayStart = cal.startOfDay(for: now)
        var out: [String: Any] = ["steps": 0, "sleepHours": 0]
        let group = DispatchGroup()

        group.enter()
        let stepQ = HKStatisticsQuery(quantityType: q(.stepCount), quantitySamplePredicate: HKQuery.predicateForSamples(withStart: dayStart, end: now), options: .cumulativeSum) { _, stats, _ in
            out["steps"] = Int(stats?.sumQuantity()?.doubleValue(for: .count()) ?? 0)
            group.leave()
        }
        store.execute(stepQ)

        // Sleep from 6 pm yesterday to noon today, asleep stages only.
        group.enter()
        let sleepStart = cal.date(byAdding: .hour, value: -6, to: dayStart)!, sleepEnd = cal.date(byAdding: .hour, value: 12, to: dayStart)!
        let sleepQ = HKSampleQuery(sampleType: HKObjectType.categoryType(forIdentifier: .sleepAnalysis)!, predicate: HKQuery.predicateForSamples(withStart: sleepStart, end: sleepEnd), limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, results, _ in
            // Sleep stages (core, deep, REM) exist from iOS 16; older phones only report plain "asleep" (raw value 1).
            var asleep: Set<Int> = [1]
            if #available(iOS 16.0, *) {
                asleep.formUnion([HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue, HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                                  HKCategoryValueSleepAnalysis.asleepDeep.rawValue, HKCategoryValueSleepAnalysis.asleepREM.rawValue])
            }
            let secs = (results as? [HKCategorySample] ?? []).filter { asleep.contains($0.value) }.reduce(0.0) { $0 + $1.endDate.timeIntervalSince($1.startDate) }
            out["sleepHours"] = secs / 3600
            group.leave()
        }
        store.execute(sleepQ)

        group.enter()
        let wQ = HKSampleQuery(sampleType: q(.bodyMass), predicate: nil, limit: 1, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]) { [weak self] _, results, _ in
            if let s = results?.first as? HKQuantitySample, let self = self {
                out["weightLb"] = s.quantity.doubleValue(for: .pound())
                out["weightDate"] = self.iso.string(from: s.endDate)
            }
            group.leave()
        }
        store.execute(wQ)

        group.notify(queue: .main) { call.resolve(out) }
    }
}
