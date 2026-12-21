// DialedLiveWidget.swift
// The Live Activity shown on the Lock Screen and in the Dynamic Island while a
// workout or run is going. Clocks tick on their own (no app updates needed).

import ActivityKit
import SwiftUI
import UIKit
import WidgetKit

@main
struct DialedLiveBundle: WidgetBundle {
    var body: some Widget {
        DialedLiveWidget()
    }
}

// MARK: - helpers

// The Dialed "D" mark (white, transparent background), embedded so the widget
// doesn't need its own asset catalog. Drawn as a template so it takes any tint.
private let dialedMarkPNG = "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"
private let dialedMarkImage: UIImage? = Data(base64Encoded: dialedMarkPNG).flatMap { UIImage(data: $0, scale: 3) }

struct DialedMark: View {
    var height: CGFloat
    var tint: Color = .white
    var body: some View {
        if let img = dialedMarkImage {
            Image(uiImage: img)
                .renderingMode(.template)
                .resizable()
                .scaledToFit()
                .frame(height: height)
                .foregroundColor(tint)
                .accessibilityLabel("DIALED")
        } else {
            Text("D").font(.system(size: height, weight: .black)).foregroundColor(tint)
        }
    }
}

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
                DynamicIslandExpandedRegion(.center) {
                    DialedMark(height: 18)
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
                HStack(spacing: 5) {
                    DialedMark(height: 13)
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
                DialedMark(height: 14)
            }
            .keylineTint(st.tint)
        }
    }
}
