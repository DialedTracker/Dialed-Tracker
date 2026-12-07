// DialedLiveWidget.swift
// The Live Activity shown on the Lock Screen and in the Dynamic Island while a
// workout or run is going. Clocks tick on their own (no app updates needed).

import ActivityKit
import SwiftUI
import WidgetKit

@main
struct DialedLiveBundle: WidgetBundle {
    var body: some Widget {
        DialedLiveWidget()
    }
}

// MARK: - helpers

extension Color {
    init(hexString: String) {
        var s = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        var v: UInt64 = 0
        guard s.count == 6, Scanner(string: s).scanHexInt64(&v) else {
            self = Color(red: 0.15, green: 0.39, blue: 0.92); return
        }
        self = Color(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
}

@available(iOS 16.1, *)
private extension DialedActivityAttributes.ContentState {
    var tint: Color { Color(hexString: accent) }
    /// run, bike and walk all show distance
    var isRun: Bool { mode != "workout" }
    var symbol: String {
        switch mode {
        case "bike": return "bicycle"
        case "walk": return "figure.walk"
        case "workout": return "dumbbell.fill"
        default: return "figure.run"
        }
    }
    var startDate: Date? { clockStart.map { Date(timeIntervalSince1970: $0) } }
    /// No count-up clock (e.g. a rest timer on its own): the countdown becomes the main clock.
    var countdownIsMain: Bool { clockStart == nil && clockText.isEmpty && countdownDate != nil }
    var countdownDate: Date? {
        guard let e = countdownEnd else { return nil }
        let d = Date(timeIntervalSince1970: e)
        return d > Date() ? d : nil
    }
}

/// Main clock: counts up while active, fixed text while paused.
@available(iOS 16.1, *)
struct MainClock: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        if let s = st.startDate, !st.paused {
            Text(timerInterval: s...Date.distantFuture, countsDown: false)
                .monospacedDigit()
        } else if st.countdownIsMain, let end = st.countdownDate {
            CountdownClock(end: end)
        } else {
            Text(st.clockText).monospacedDigit()
        }
    }
}

/// Countdown (rest between sets / timed hold).
@available(iOS 16.1, *)
struct CountdownClock: View {
    let end: Date
    var body: some View {
        let now = Date()
        return Text(timerInterval: (now < end ? now : end)...end, countsDown: true)
            .monospacedDigit()
    }
}

// MARK: - Lock Screen

@available(iOS 16.1, *)
struct LockScreenView: View {
    let st: DialedActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: st.symbol).foregroundColor(st.tint)
                Text(st.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                Spacer(minLength: 4)
                if st.paused {
                    Text("Paused").font(.caption.weight(.semibold)).foregroundColor(.secondary)
                }
            }
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    MainClock(st: st)
                        .font(.system(size: 34, weight: .bold, design: .rounded))
                        .frame(maxWidth: 170, alignment: .leading)
                    Text(st.countdownIsMain ? st.countdownLabel : "Time").font(.caption).foregroundColor(.secondary)
                }
                Spacer(minLength: 8)
                if st.isRun {
                    VStack(alignment: .trailing, spacing: 2) {
                        HStack(alignment: .firstTextBaseline, spacing: 3) {
                            Text(st.distance).font(.system(size: 34, weight: .bold, design: .rounded)).monospacedDigit()
                            Text(st.unit).font(.headline).foregroundColor(.secondary)
                        }
                        Text(st.unit == "km" ? "Kilometres" : "Miles").font(.caption).foregroundColor(.secondary)
                    }
                } else if !st.countdownIsMain, let end = st.countdownDate {
                    VStack(alignment: .trailing, spacing: 2) {
                        CountdownClock(end: end)
                            .font(.system(size: 34, weight: .bold, design: .rounded))
                            .foregroundColor(st.tint)
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 120, alignment: .trailing)
                        Text(st.countdownLabel).font(.caption).foregroundColor(.secondary)
                    }
                }
            }
            if !st.detail.isEmpty {
                Text(st.detail).font(.footnote).foregroundColor(.secondary).lineLimit(1)
            }
        }
        .padding(16)
    }
}

// MARK: - Widget

@available(iOS 16.1, *)
struct DialedLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DialedActivityAttributes.self) { context in
            LockScreenView(st: context.state)
                .activityBackgroundTint(Color.black.opacity(0.75))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let st = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        Image(systemName: st.symbol).foregroundColor(st.tint)
                        Text(st.title).font(.caption.weight(.semibold)).lineLimit(1)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if st.paused {
                        Text("Paused").font(.caption.weight(.semibold)).foregroundColor(.secondary).padding(.trailing, 4)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(alignment: .firstTextBaseline) {
                        MainClock(st: st)
                            .font(.system(size: 30, weight: .bold, design: .rounded))
                            .frame(maxWidth: 150, alignment: .leading)
                        Spacer(minLength: 8)
                        if st.isRun {
                            HStack(alignment: .firstTextBaseline, spacing: 3) {
                                Text(st.distance).font(.system(size: 30, weight: .bold, design: .rounded)).monospacedDigit()
                                Text(st.unit).font(.subheadline).foregroundColor(.secondary)
                            }
                        } else if !st.countdownIsMain, let end = st.countdownDate {
                            VStack(alignment: .trailing, spacing: 0) {
                                CountdownClock(end: end)
                                    .font(.system(size: 30, weight: .bold, design: .rounded))
                                    .foregroundColor(st.tint)
                                    .multilineTextAlignment(.trailing)
                                    .frame(maxWidth: 110, alignment: .trailing)
                                Text(st.countdownLabel).font(.caption2).foregroundColor(.secondary)
                            }
                        }
                    }
                    .padding(.horizontal, 4)
                    if !st.detail.isEmpty {
                        Text(st.detail).font(.caption).foregroundColor(.secondary).lineLimit(1)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 4)
                    }
                }
            } compactLeading: {
                // Left of the camera: the main clock (workout time or run time)
                HStack(spacing: 4) {
                    Image(systemName: st.symbol).font(.caption2).foregroundColor(st.tint)
                    MainClock(st: st)
                        .font(.caption.weight(.semibold))
                        .monospacedDigit()
                        .frame(maxWidth: 50, alignment: .leading)
                }
            } compactTrailing: {
                // Right of the camera: distance for runs, rest countdown for workouts
                if st.isRun {
                    Text("\(st.distance) \(st.unit)")
                        .font(.caption.weight(.semibold))
                        .monospacedDigit()
                        .foregroundColor(st.tint)
                } else if !st.countdownIsMain, let end = st.countdownDate {
                    CountdownClock(end: end)
                        .font(.caption.weight(.semibold))
                        .foregroundColor(st.tint)
                        .frame(maxWidth: 44, alignment: .trailing)
                } else {
                    Text(st.paused ? "Paused" : st.countdownLabel)
                        .font(.caption.weight(.semibold))
                        .foregroundColor(st.tint)
                }
            } minimal: {
                Image(systemName: st.symbol).foregroundColor(st.tint)
            }
            .keylineTint(st.tint)
        }
    }
}
