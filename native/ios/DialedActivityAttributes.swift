// DialedActivityAttributes.swift
// Shared by the app (DialedLivePlugin) and the DialedLive widget extension.
// Describes what the Lock Screen / Dynamic Island shows during a workout or a run.

import Foundation
import ActivityKit

@available(iOS 16.1, *)
public struct DialedActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// "run", "bike", "walk" or "workout"
        public var mode: String
        /// e.g. "Morning Run" or "Push day"
        public var title: String
        /// Secondary line, e.g. "8:45 /mi" or "Bench press · Set 2 of 4"
        public var detail: String
        /// Main clock counts up from this time (seconds since 1970). nil = paused.
        public var clockStart: Double?
        /// Clock text to show while paused, e.g. "24:13"
        public var clockText: String
        /// When set, a countdown to this time (seconds since 1970) is shown, e.g. rest between sets.
        public var countdownEnd: Double?
        /// Label for the countdown, e.g. "Rest"
        public var countdownLabel: String
        /// Run distance, e.g. "3.12"
        public var distance: String
        /// "mi" or "km"
        public var unit: String
        /// Paused / auto-paused
        public var paused: Bool
        /// The user's accent colour as hex, e.g. "#2563eb"
        public var accent: String

        public init(mode: String, title: String, detail: String, clockStart: Double?, clockText: String,
                    countdownEnd: Double?, countdownLabel: String, distance: String, unit: String,
                    paused: Bool, accent: String) {
            self.mode = mode; self.title = title; self.detail = detail; self.clockStart = clockStart
            self.clockText = clockText; self.countdownEnd = countdownEnd; self.countdownLabel = countdownLabel
            self.distance = distance; self.unit = unit; self.paused = paused; self.accent = accent
        }
    }

    public var kind: String

    public init(kind: String) { self.kind = kind }
}
