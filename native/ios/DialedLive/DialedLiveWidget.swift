// DialedLiveWidget.swift
// DIALED Live Activity: Lock Screen and Dynamic Island (compact, minimal, expanded) for workouts and runs.
// Clocks, countdowns and the rest progress bar are driven by the system (Text/ProgressView timerInterval),
// so they stay live with no updates from the app. Buttons use App Intents (iOS 17+); on iOS 16 the same
// layouts show without buttons. Tapping anywhere else opens the active session (dialed://live/...).

import ActivityKit
import AppIntents
import SwiftUI
import UIKit
import WidgetKit

@main
struct DialedLiveBundle: WidgetBundle {
    var body: some Widget {
        DialedLiveWidget()
    }
}

// MARK: - Brand mark

// The official DIALED "D" mark, cut from the 1024 px app icon (white on transparent, proportions untouched).
// Embedded so the extension needs no asset catalog. Drawn as a template so it renders crisp white.
private let dialedMarkPNG = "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"
private let dialedMarkImage: UIImage? = Data(base64Encoded: dialedMarkPNG).flatMap { UIImage(data: $0, scale: 3) }

struct DialedMark: View {
    var height: CGFloat
    var body: some View {
        if let img = dialedMarkImage {
            Image(uiImage: img)
                .renderingMode(.template)
                .resizable()
                .aspectRatio(contentMode: .fit)
                .frame(height: height)
                .foregroundColor(.white)
                .accessibilityLabel("DIALED")
        } else {
            Text("D").font(.system(size: height, weight: .black)).foregroundColor(.white)
        }
    }
}

extension Color {
    init(hexString: String) {
        var s = hexString.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        var v: UInt64 = 0
        guard s.count == 6, Scanner(string: s).scanHexInt64(&v) else { self = .white; return }
        self = Color(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
}

// MARK: - State helpers

@available(iOS 16.1, *)
extension DialedActivityAttributes.ContentState {
    /// Equipped skin highlight (white in the default look) and its darker partner
    var tint: Color { Color(hexString: accent) }
    var tint2: Color { Color(hexString: accent2 ?? accent) }
    var isRun: Bool { mode != "workout" }
    var ph: String { phase ?? (countdownEnd != nil ? "rest" : "work") }
    var isDone: Bool { ph == "done" }
    var startDate: Date? { clockStart.map { Date(timeIntervalSince1970: $0) } }
    var cdEnd: Date? {
        guard let e = countdownEnd else { return nil }
        let d = Date(timeIntervalSince1970: e)
        return d > Date() ? d : nil
    }
    /// Full span of the current countdown, for the progress bar
    var cdRange: ClosedRange<Date>? {
        guard let end = cdEnd else { return nil }
        let full = restSecs ?? 90
        var start = Date(timeIntervalSince1970: countdownStart ?? (end.timeIntervalSince1970 - full))
        if start >= end { start = end.addingTimeInterval(-1) }
        return start...end
    }
    var resting: Bool { !isRun && (ph == "rest" || ph == "hold") && cdEnd != nil }
    var setsProgress: Double {
        guard let t = setsTotal, t > 0 else { return 0 }
        return min(1, max(0, Double(setsDone ?? 0) / Double(t)))
    }
    var setLine: String { [setText, target].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ") }
    var deepLink: URL { URL(string: isRun ? "dialed://live/run" : "dialed://live/workout")! }
    var symbol: String {
        switch mode {
        case "bike": return "bicycle"
        case "walk": return "figure.walk"
        case "workout": return "dumbbell.fill"
        default: return "figure.run"
        }
    }
}

// MARK: - Building blocks

/// Session clock: counts up while active, fixed text while paused.
@available(iOS 16.1, *)
struct ElapsedClock: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        if let s = st.startDate, !st.paused {
            Text(timerInterval: s...Date.distantFuture, countsDown: false).monospacedDigit()
        } else {
            Text(st.clockText.isEmpty ? "0:00" : st.clockText).monospacedDigit()
        }
    }
}

/// Countdown (rest between sets or a timed hold).
@available(iOS 16.1, *)
struct Countdown: View {
    let end: Date
    var body: some View {
        let now = Date()
        return Text(timerInterval: (now < end ? now : end)...end, countsDown: true).monospacedDigit()
    }
}

/// Glowing rest bar in the skin colour. The system animates it; the app sends nothing per second.
@available(iOS 16.1, *)
struct RestBar: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        if let r = st.cdRange {
            ProgressView(timerInterval: r, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                .progressViewStyle(.linear)
                .tint(st.tint)
                .shadow(color: st.tint.opacity(0.55), radius: 3)
        }
    }
}

@available(iOS 16.1, *)
struct SetsBar: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        ProgressView(value: st.setsProgress)
            .progressViewStyle(.linear)
            .tint(st.tint)
            .shadow(color: st.tint.opacity(0.45), radius: 2.5)
    }
}

struct Caps: View {
    let text: String
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 10.5, weight: .bold))
            .tracking(1.1)
            .foregroundColor(.white.opacity(0.5))
            .lineLimit(1)
    }
}

/// Small status on the right: Live / Paused for runs, Rest / Hold / Set for workouts.
@available(iOS 16.1, *)
struct StatusTag: View {
    let st: DialedActivityAttributes.ContentState
    private var label: String {
        if st.isDone { return "Done" }
        if st.paused { return "Paused" }
        if st.isRun { return "Live" }
        if st.resting { return st.ph == "hold" ? "Hold" : "Rest" }
        return "Training"
    }
    var body: some View {
        HStack(spacing: 5) {
            Circle()
                .fill(st.paused ? Color.white.opacity(0.35) : st.tint)
                .frame(width: 6, height: 6)
                .shadow(color: st.paused ? .clear : st.tint.opacity(0.9), radius: 3)
            Text(label)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(st.paused ? .white.opacity(0.6) : .white.opacity(0.85))
        }
    }
}

@available(iOS 17.0, *)
struct ActButton: View {
    let title: String
    let icon: String
    let action: String
    let primary: Bool
    let tint: Color
    var body: some View {
        Button(intent: DialedLiveActionIntent(action: action)) {
            HStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 12, weight: .bold))
                Text(title).font(.system(size: 14, weight: .semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 9)
            .foregroundColor(primary ? .black : .white)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(primary ? tint : Color.white.opacity(0.12))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(primary ? Color.white.opacity(0.35) : tint.opacity(0.3), lineWidth: 0.6)
            )
        }
        .buttonStyle(.plain)
    }
}

/// Session controls. Shown only where iOS supports Live Activity buttons (iOS 17+).
@available(iOS 16.1, *)
struct Controls: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        if #available(iOS 17.0, *) {
            if st.isDone {
                EmptyView()
            } else if st.isRun {
                HStack(spacing: 8) {
                    if st.paused {
                        ActButton(title: "Resume", icon: "play.fill", action: "resume", primary: true, tint: st.tint)
                    } else {
                        ActButton(title: "Pause", icon: "pause.fill", action: "pause", primary: false, tint: st.tint)
                    }
                }
            } else if st.resting && st.ph == "rest" {
                HStack(spacing: 8) {
                    ActButton(title: "+15s", icon: "plus", action: "add", primary: false, tint: st.tint)
                    ActButton(title: "Skip rest", icon: "forward.end.fill", action: "skip", primary: true, tint: st.tint)
                }
            } else if st.ph == "work" {
                ActButton(title: "Complete set", icon: "checkmark", action: "complete", primary: true, tint: st.tint)
            }
        }
    }
}

@available(iOS 16.1, *)
struct Metric<V: View>: View {
    let label: String
    var alignment: HorizontalAlignment = .leading
    @ViewBuilder let value: () -> V
    var body: some View {
        VStack(alignment: alignment, spacing: 3) {
            Caps(text: label)
            value()
        }
    }
}

// MARK: - Bodies (shared by the Lock Screen and the expanded island)

@available(iOS 16.1, *)
struct RunBody: View {
    let st: DialedActivityAttributes.ContentState
    var big: CGFloat = 34
    var body: some View {
        HStack(alignment: .lastTextBaseline, spacing: 10) {
            Metric(label: st.unit == "km" ? "Kilometres" : "Miles") {
                Text(st.distance.isEmpty ? "0.00" : st.distance)
                    .font(.system(size: big, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText())
                    .foregroundColor(st.paused ? .white.opacity(0.6) : .white)
            }
            Spacer(minLength: 4)
            Metric(label: st.paceLabel ?? "Pace", alignment: .center) {
                HStack(alignment: .lastTextBaseline, spacing: 2) {
                    Text(st.pace ?? "–:––").font(.system(size: big * 0.55, weight: .semibold, design: .rounded)).monospacedDigit()
                    Text(st.paceUnit ?? "").font(.system(size: 11, weight: .medium)).foregroundColor(.white.opacity(0.5))
                }
            }
            Spacer(minLength: 4)
            Metric(label: "Time", alignment: .trailing) {
                ElapsedClock(st: st)
                    .font(.system(size: big * 0.55, weight: .semibold, design: .rounded))
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 86, alignment: .trailing)
            }
        }
    }
}

@available(iOS 16.1, *)
struct RestBody: View {
    let st: DialedActivityAttributes.ContentState
    var big: CGFloat = 40
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .bottom, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Caps(text: st.ph == "hold" ? "Hold" : "Rest")
                    if let end = st.cdEnd {
                        Countdown(end: end)
                            .font(.system(size: big, weight: .bold, design: .rounded))
                            .frame(maxWidth: big * 2.6, alignment: .leading)
                    }
                }
                Spacer(minLength: 6)
                VStack(alignment: .trailing, spacing: 2) {
                    Caps(text: st.ph == "hold" ? "Now" : "Up next")
                    Text(st.exercise ?? st.title)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                    if !st.setLine.isEmpty {
                        Text(st.setLine).font(.system(size: 12)).foregroundColor(.white.opacity(0.6)).lineLimit(1)
                    }
                }
            }
            RestBar(st: st)
        }
    }
}

@available(iOS 16.1, *)
struct WorkBody: View {
    let st: DialedActivityAttributes.ContentState
    var big: CGFloat = 22
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(st.exercise ?? st.title)
                        .font(.system(size: big, weight: .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                    if !st.setLine.isEmpty {
                        Text(st.setLine).font(.system(size: 13)).foregroundColor(.white.opacity(0.65)).lineLimit(1)
                    }
                }
                Spacer(minLength: 6)
                VStack(alignment: .trailing, spacing: 2) {
                    ElapsedClock(st: st)
                        .font(.system(size: 17, weight: .semibold, design: .rounded))
                        .multilineTextAlignment(.trailing)
                        .frame(maxWidth: 80, alignment: .trailing)
                    Caps(text: "Elapsed")
                }
            }
            if let t = st.setsTotal, t > 0 {
                HStack(spacing: 8) {
                    SetsBar(st: st)
                    Text("\(st.setsDone ?? 0)/\(t)")
                        .font(.system(size: 11, weight: .semibold))
                        .monospacedDigit()
                        .foregroundColor(.white.opacity(0.55))
                }
            }
        }
    }
}

@available(iOS 16.1, *)
struct DoneBody: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().stroke(st.tint.opacity(0.9), lineWidth: 2.5).shadow(color: st.tint.opacity(0.7), radius: 4)
                Image(systemName: "checkmark").font(.system(size: 15, weight: .bold)).foregroundColor(.white)
            }
            .frame(width: 34, height: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(st.isRun ? "Run complete" : "Workout complete")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundColor(.white)
                Text(st.summary ?? st.detail)
                    .font(.system(size: 13))
                    .foregroundColor(.white.opacity(0.65))
                    .lineLimit(2)
            }
            Spacer(minLength: 0)
        }
    }
}

// MARK: - Lock Screen

@available(iOS 16.1, *)
struct LockScreenView: View {
    let st: DialedActivityAttributes.ContentState
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                DialedMark(height: 18)
                Text(st.title.uppercased())
                    .font(.system(size: 12, weight: .bold))
                    .tracking(1.1)
                    .foregroundColor(.white.opacity(0.6))
                    .lineLimit(1)
                Spacer(minLength: 6)
                StatusTag(st: st)
            }
            if st.isDone {
                DoneBody(st: st)
            } else if st.isRun {
                RunBody(st: st)
            } else if st.resting {
                RestBody(st: st)
            } else {
                WorkBody(st: st)
            }
            Controls(st: st)
        }
        .padding(16)
        .widgetURL(st.deepLink)
    }
}

// MARK: - Widget

@available(iOS 16.1, *)
struct DialedLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: DialedActivityAttributes.self) { context in
            LockScreenView(st: context.state)
                .activityBackgroundTint(Color.black)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let st = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    DialedMark(height: 22)
                        .padding(.leading, 6)
                        .padding(.top, 2)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Group {
                        if st.isRun || st.isDone {
                            StatusTag(st: st)
                        } else {
                            ElapsedClock(st: st)
                                .font(.system(size: 15, weight: .semibold, design: .rounded))
                                .foregroundColor(.white.opacity(0.75))
                                .multilineTextAlignment(.trailing)
                                .frame(maxWidth: 70, alignment: .trailing)
                        }
                    }
                    .padding(.trailing, 6)
                    .padding(.top, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(st.isRun || st.isDone ? st.title : st.resting ? (st.ph == "hold" ? "Hold" : "Rest") : (st.setText ?? st.title))
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(.white.opacity(0.7))
                        .lineLimit(1)
                        .padding(.top, 4)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 10) {
                        if st.isDone {
                            DoneBody(st: st)
                        } else if st.isRun {
                            RunBody(st: st, big: 30)
                        } else if st.resting {
                            RestBody(st: st, big: 34)
                        } else {
                            WorkBody(st: st, big: 20)
                        }
                        Controls(st: st)
                    }
                    .padding(.horizontal, 6)
                    .padding(.top, 2)
                }
            } compactLeading: {
                DialedMark(height: 15)
                    .padding(.leading, 2)
            } compactTrailing: {
                if st.isDone {
                    Image(systemName: "checkmark")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(st.tint)
                } else if st.isRun {
                    HStack(spacing: 3) {
                        if st.paused {
                            Image(systemName: "pause.fill").font(.system(size: 9, weight: .bold)).foregroundColor(.white.opacity(0.6))
                        }
                        Text(st.distance.isEmpty ? "0.00" : st.distance)
                            .font(.system(size: 14, weight: .semibold, design: .rounded))
                            .monospacedDigit()
                            .contentTransition(.numericText())
                        Text(st.unit).font(.system(size: 10, weight: .medium)).foregroundColor(.white.opacity(0.55))
                    }
                    .foregroundColor(st.paused ? .white.opacity(0.6) : .white)
                } else if st.resting, let r = st.cdRange, let end = st.cdEnd {
                    HStack(spacing: 5) {
                        ProgressView(timerInterval: r, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                            .progressViewStyle(.circular)
                            .tint(st.tint)
                            .frame(width: 14, height: 14)
                        Countdown(end: end)
                            .font(.system(size: 14, weight: .semibold, design: .rounded))
                            .multilineTextAlignment(.trailing)
                            .frame(maxWidth: 40, alignment: .trailing)
                    }
                } else {
                    ElapsedClock(st: st)
                        .font(.system(size: 14, weight: .semibold, design: .rounded))
                        .foregroundColor(st.paused ? .white.opacity(0.6) : .white)
                        .multilineTextAlignment(.trailing)
                        .frame(maxWidth: 52, alignment: .trailing)
                }
            } minimal: {
                if st.resting, let r = st.cdRange {
                    ZStack {
                        ProgressView(timerInterval: r, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                            .progressViewStyle(.circular)
                            .tint(st.tint)
                        DialedMark(height: 9)
                    }
                } else {
                    DialedMark(height: 14)
                }
            }
            .keylineTint(st.tint)
            .widgetURL(st.deepLink)
        }
    }
}
