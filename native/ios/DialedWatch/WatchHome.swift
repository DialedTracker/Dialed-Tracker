// WatchHome.swift
// One calm screen: heart rate big, distance and time from the iPhone, and pause / resume / finish.
import SwiftUI

struct WatchHome: View {
    @EnvironmentObject var w: WorkoutManager
    @State private var confirmEnd = false
    private let accent = Color(red: 0.23, green: 0.51, blue: 0.96)

    var body: some View {
        if w.active { live } else { idle }
    }

    private var idle: some View {
        VStack(spacing: 8) {
            Text("DIALED").font(.system(size: 22, weight: .black)).tracking(1)
            Text("Start a run, walk or ride on your iPhone. Your heart rate shows up here and in the app.")
                .font(.system(size: 14, weight: .medium))
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
        }
        .padding(.horizontal, 6)
    }

    private var live: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Circle().fill(w.paused ? Color.white.opacity(0.5) : Color.green).frame(width: 7, height: 7)
                Text(w.paused ? "Paused" : label).font(.system(size: 13, weight: .semibold)).foregroundStyle(.secondary)
            }
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(w.heartRate > 0 ? "\(Int(w.heartRate.rounded()))" : "--")
                    .font(.system(size: 52, weight: .heavy, design: .rounded)).monospacedDigit()
                Image(systemName: "heart.fill").font(.system(size: 16, weight: .bold)).foregroundStyle(Color.red)
            }
            HStack(spacing: 14) {
                stat(w.dist, w.unit)
                stat(w.time, "time")
                stat(w.pace, w.paceLabel.lowercased())
            }
            Spacer(minLength: 2)
            if w.paused {
                HStack(spacing: 8) {
                    Button { w.ask("resume") } label: { Image(systemName: "play.fill") }.tint(accent)
                    Button { confirmEnd = true } label: { Image(systemName: "flag.checkered") }.tint(.gray)
                }
            } else {
                Button { w.ask("pause") } label: { Label("Pause", systemImage: "pause.fill") }
            }
        }
        .confirmationDialog("Finish this \(noun)?", isPresented: $confirmEnd) {
            Button("Finish") { w.ask("end") }
            Button("Keep going", role: .cancel) {}
        }
    }

    private var label: String { w.activity == "bike" ? "Ride" : w.activity == "walk" ? "Walk" : "Run" }
    private var noun: String { w.activity == "bike" ? "ride" : w.activity == "walk" ? "walk" : "run" }

    private func stat(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(v).font(.system(size: 17, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
            Text(l).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary)
        }
    }
}
