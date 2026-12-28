import WidgetKit
import SwiftUI
import ActivityKit
import AppIntents

// Draws the drive's Live Activity (DriveActivity.swift, shared with the app): lock screen, Dynamic Island, StandBy.

@main
struct DriveWidgetBundle: WidgetBundle {
    var body: some Widget {
        if #available(iOS 18.0, *) {
            DriveLiveActivity18()
        } else {
            DriveLiveActivity()
        }
        DriveOpenWidget()
    }
}

private let orange = Color(red: 1.0, green: 0.42, blue: 0.1)

// Where a tap on the drive goes. On the CarPlay dashboard, CarPlay opens the app's car screen (Finish drive,
// Follow a route) with this URL; on the lock screen and Dynamic Island it opens the app on the phone, as before.
// Registered in the app's Info.plist (CFBundleURLTypes); CarPlayPlugin.swift and SceneDelegate.swift read it.
private let driveURL = URL(string: "dragondrive://drive")

// A real (home screen / CarPlay dashboard) widget. Apple documents widgetURL -> the app's CarPlay screen for widgets
// only, and the Live Activity's tile did not open it in a real car (build 19), so this one is offered on the dashboard
// beside it. It holds no live state: the tap is the point (it opens the car screen, where Finish drive is).
struct OpenEntry: TimelineEntry { let date = Date() }
struct OpenProvider: TimelineProvider {
    func placeholder(in context: Context) -> OpenEntry { OpenEntry() }
    func getSnapshot(in context: Context, completion: @escaping (OpenEntry) -> Void) { completion(OpenEntry()) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<OpenEntry>) -> Void) {
        completion(Timeline(entries: [OpenEntry()], policy: .never))
    }
}
struct OpenView: View {
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "steeringwheel").font(.largeTitle).foregroundColor(orange)
            Text("Dragon Drive").font(.headline)
            Text("Tap to open").font(.caption).foregroundColor(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .widgetURL(driveURL)
    }
}
struct DriveOpenWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DriveOpen", provider: OpenProvider()) { _ in
            if #available(iOS 17.0, *) {
                OpenView().containerBackground(.black, for: .widget)
            } else {
                OpenView().background(Color.black)
            }
        }
        .configurationDisplayName("Dragon Drive")
        .description("Open Dragon Drive, on the phone or in the car.")
        .supportedFamilies([.systemSmall])
    }
}

// iOS 18+ lets the activity say what it looks like in the small family, which is what CarPlay's dashboard draws
// (iOS 26). Without it CarPlay builds the tile from the compact island views and the tap URL may not be used.
// Two widgets share one configuration because the modifier can't be applied conditionally to the same type.
@available(iOS 18.0, *)
struct DriveLiveActivity18: Widget {
    var body: some WidgetConfiguration { driveConfig().supplementalActivityFamilies([.small]) }
}

struct DriveLiveActivity: Widget {
    var body: some WidgetConfiguration { driveConfig() }
}

private func driveConfig() -> some WidgetConfiguration {
        ActivityConfiguration(for: DriveActivityAttributes.self) { ctx in
            Group {
                if #available(iOS 18.0, *) {
                    FamilyView(ctx: ctx)
                } else {
                    LockScreenView(ctx: ctx)
                }
            }
            .activityBackgroundTint(Color.black.opacity(0.85))
            .activitySystemActionForegroundColor(.white)
            .widgetURL(driveURL)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Recording", systemImage: "record.circle").foregroundColor(orange).font(.caption)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(ctx.state.distance).font(.headline).monospacedDigit()
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(timerInterval: ctx.attributes.start...Date.distantFuture, countsDown: false)
                        .font(.title2).monospacedDigit().multilineTextAlignment(.center)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    FinishButton(show: ctx.state.canFinish)
                }
            } compactLeading: {
                Image(systemName: "record.circle").foregroundColor(orange)
            } compactTrailing: {
                Text(timerInterval: ctx.attributes.start...Date.distantFuture, countsDown: false)
                    .monospacedDigit().frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "record.circle").foregroundColor(orange)
            }
            // CarPlay draws the dashboard tile from the compact views above, so the tap URL goes on the island too.
            .widgetURL(driveURL)
        }
    }

// Picks the small layout (CarPlay dashboard, Apple Watch) or the usual lock screen one.
@available(iOS 18.0, *)
struct FamilyView: View {
    @Environment(\.activityFamily) var family
    let ctx: ActivityViewContext<DriveActivityAttributes>
    var body: some View {
        if family == .small {
            HStack(spacing: 8) {
                Image(systemName: "record.circle").foregroundColor(orange)
                Text(timerInterval: ctx.attributes.start...Date.distantFuture, countsDown: false)
                    .font(.title3).monospacedDigit().foregroundColor(.white)
                Spacer(minLength: 0)
            }
            .padding(12)
        } else {
            LockScreenView(ctx: ctx)
        }
    }
}

struct LockScreenView: View {
    let ctx: ActivityViewContext<DriveActivityAttributes>
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Dragon Drive").font(.caption).foregroundColor(orange)
                Text(timerInterval: ctx.attributes.start...Date.distantFuture, countsDown: false)
                    .font(.system(size: 34, weight: .semibold)).monospacedDigit().foregroundColor(.white)
                Text(ctx.state.distance.isEmpty ? ctx.state.source : ctx.state.distance + " · " + ctx.state.source)
                    .font(.subheadline).foregroundColor(.white.opacity(0.75))
            }
            Spacer()
            FinishButton(show: ctx.state.canFinish)
        }
        .padding(16)
    }
}

struct FinishButton: View {
    let show: Bool
    var body: some View {
        if show {
            if #available(iOS 17.0, *) {
                Button(intent: FinishFromLockScreenIntent()) {
                    Text("Finish").font(.headline).padding(.horizontal, 6)
                }
                .tint(orange)
                .buttonStyle(.borderedProminent)
            }
        }
    }
}
