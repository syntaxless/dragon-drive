import Foundation
import AppIntents
import ActivityKit

// The drive on the lock screen and in the Dynamic Island (a Live Activity). This file is in both targets: the app
// (DriveRecorder starts, updates and ends the activity through LiveDrive) and the DriveWidget extension (draws it).
// Waking a locked phone shows the drive's time and distance with a Finish button, with no unlock.

@available(iOS 16.2, *)
struct DriveActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var distance: String        // "12.3 mi", or "" for a Bluetooth drive the page records
        var source: String          // "Phone GPS", "RaceBox", "Bluetooth GPS"
        var canFinish: Bool         // false for a page drive: the Finish button would need the app open
    }
    var start: Date
}

// The lock screen's Finish button. iOS runs a LiveActivityIntent in the app's process, even with the phone locked,
// so it reaches the recorder through the same notification the car screen uses (no import of DriveRecorder here,
// because the widget extension compiles this file too).
@available(iOS 17.0, *)
struct FinishFromLockScreenIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Finish recording"
    static var description = IntentDescription("Finishes and saves the drive you're recording.")
    static var openAppWhenRun: Bool = false
    static var isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        await MainActor.run {
            NotificationCenter.default.post(name: Notification.Name("DDRecorderCommand"), object: nil,
                                            userInfo: ["action": "finish", "origin": "lockscreen"])
        }
        return .result()
    }
}

#if !WIDGET_EXTENSION
import TurboloserKit

// App side: one activity at a time, following the recorder's state. The rules (update only on a change and at most
// every 15 s, since distance moves in 0.1 steps and iOS budgets updates; leave it once swiped away; end strays from an
// earlier launch) are TurboloserKit's LiveActivityController, shared with Dyno Logger. Started from the background
// this can fail (iOS allows it only inside an App Intent such as Siri's start); the next call, at the latest when the
// app comes on screen, tries again.
@available(iOS 16.2, *)
final class LiveDrive {
    static let shared = LiveDrive()
    private let controller = LiveActivityController<DriveActivityAttributes>(minInterval: 15)

    // on: a drive is recording (here or in the page). Called on every recorder state change and every 5 s.
    func sync(on: Bool, start: Date, state: DriveActivityAttributes.ContentState) {
        DispatchQueue.main.async {
            self.controller.sync(on: on, attributes: DriveActivityAttributes(start: start), state: state)
        }
    }
}
#endif
