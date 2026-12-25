// DialedActivityAttributes.swift
// Shared by the app (DialedLivePlugin, DialedActivityIntents) and the DialedLive widget extension.
// Describes what the Lock Screen and the Dynamic Island show during a workout or a run.
// New fields are optional, so an activity started by an older build still decodes.

import Foundation
import ActivityKit

@available(iOS 16.1, *)
public struct DialedActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        /// "run", "bike", "walk" or "workout"
        public var mode: String
        /// e.g. "Morning Run" or "Deadlift day"
        public var title: String
        /// Secondary line, e.g. "8:45 /mi avg pace"
        public var detail: String
        /// Main clock counts up from this time (seconds since 1970). nil = paused.
        public var clockStart: Double?
        /// Clock text shown while paused, e.g. "24:13"
        public var clockText: String
        /// Countdown to this time (seconds since 1970), e.g. rest between sets or a timed hold.
        public var countdownEnd: Double?
        /// Label for the countdown, e.g. "Rest"
        public var countdownLabel: String
        /// Run distance, e.g. "3.12"
        public var distance: String
        /// "mi" or "km"
        public var unit: String
        /// Paused / auto-paused
        public var paused: Bool
        /// Equipped skin: highlight colour (hex). White in the default black-and-white look.
        public var accent: String

        // ---- added for the DIALED Live Activity redesign ----
        /// "work", "rest", "hold" or "done" (workouts); "done" also ends a run
        public var phase: String?
        /// Exercise shown: the current set while working, the next set while resting
        public var exercise: String?
        /// e.g. "Set 2 of 4"
        public var setText: String?
        /// e.g. "5 reps · 310 lb"
        public var target: String?
        /// The set after this one (used when Complete Set is pressed on the Lock Screen)
        public var nextExercise: String?
        public var nextSetText: String?
        public var nextTarget: String?
        /// Rest length after the current set, in seconds
        public var restSecs: Double?
        /// The current set is the last one of the workout
        public var lastSet: Bool?
        /// Countdown start (seconds since 1970) so the progress bar knows its full length
        public var countdownStart: Double?
        public var setsDone: Int?
        public var setsTotal: Int?
        /// Run pace, e.g. "8:21", unit "/mi", label "Avg pace"
        public var pace: String?
        public var paceUnit: String?
        public var paceLabel: String?
        /// Skin shadow colour (hex) for gradients
        public var accent2: String?
        /// Completion line, e.g. "52 min · 19 sets · 25.7k lb"
        public var summary: String?

        public init(mode: String, title: String, detail: String, clockStart: Double?, clockText: String,
                    countdownEnd: Double?, countdownLabel: String, distance: String, unit: String,
                    paused: Bool, accent: String,
                    phase: String? = nil, exercise: String? = nil, setText: String? = nil, target: String? = nil,
                    nextExercise: String? = nil, nextSetText: String? = nil, nextTarget: String? = nil,
                    restSecs: Double? = nil, lastSet: Bool? = nil, countdownStart: Double? = nil,
                    setsDone: Int? = nil, setsTotal: Int? = nil, pace: String? = nil, paceUnit: String? = nil,
                    paceLabel: String? = nil, accent2: String? = nil, summary: String? = nil) {
            self.mode = mode; self.title = title; self.detail = detail; self.clockStart = clockStart
            self.clockText = clockText; self.countdownEnd = countdownEnd; self.countdownLabel = countdownLabel
            self.distance = distance; self.unit = unit; self.paused = paused; self.accent = accent
            self.phase = phase; self.exercise = exercise; self.setText = setText; self.target = target
            self.nextExercise = nextExercise; self.nextSetText = nextSetText; self.nextTarget = nextTarget
            self.restSecs = restSecs; self.lastSet = lastSet; self.countdownStart = countdownStart
            self.setsDone = setsDone; self.setsTotal = setsTotal; self.pace = pace; self.paceUnit = paceUnit
            self.paceLabel = paceLabel; self.accent2 = accent2; self.summary = summary
        }
    }

    public var kind: String

    public init(kind: String) { self.kind = kind }
}
