import Foundation
import Capacitor
import CoreLocation
import UIKit
import TurboloserKit

// Background GPS for a drive.
//
// iOS keeps the app running with the screen locked because it is receiving location (UIBackgroundModes:
// location, allowsBackgroundLocationUpdates, the blue location pill), but the web view's JavaScript is
// suspended while the app is in the background, so a fix pushed to JavaScript then is lost. This plugin
// keeps every fix in native memory instead and the web app collects them with drain(): every second while
// it is on screen, and straight away when it comes back. Nothing is lost while the phone is locked.
// Each fix has a sequence number and stays here until the page confirms it has it (drain's `after`), so
// an answer lost while the page was being paused costs nothing: the next drain sends the fixes again.
// drain() also returns `diag`, a few counters that show what happened while the phone was locked.
//
// The location setup itself is TurboloserKit's RunLocation, the same as the app's DriveRecorder and the Dyno Logger:
// best accuracy, never paused, background updates with the blue pill, a CLBackgroundActivitySession on iOS 17+.
// In builds with DriveRecorder the page uses this plugin only to keep the app awake while it records from a Dragy or
// other Bluetooth GPS (geoWatch), and as the fallback when the recorder doesn't answer.
@objc(DriveLocationPlugin)
public class DriveLocationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DriveLocationPlugin"
    public let jsName = "DriveLocation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    private var loc: RunLocation?           // made on the main thread on first use
    private var running = false
    private var started = Date()
    private var fixes: [[String: Any]] = []
    private var error: String?
    private let lock = NSLock()
    private let maxKept = 20000       // about 5.5 hours at 1 Hz between two drains
    private var seq = 0
    private var total = 0
    private var inBackground = 0      // fixes received while the app was not on screen
    private var lastFix: Date?
    private var events: [String] = []
    private var observing = false

    private func note(_ e: String) {
        let f = DateFormatter(); f.dateFormat = "HH:mm:ss"
        lock.lock(); events.append("\(e) \(f.string(from: Date()))"); if events.count > 30 { events.removeFirst(events.count - 30) }; lock.unlock()
    }

    private func observeApp() {
        if observing { return }
        observing = true
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self = self, self.running else { return }
            self.note("background")
        }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self = self, self.running else { return }
            self.note("foreground")
        }
        nc.addObserver(forName: UIApplication.protectedDataWillBecomeUnavailableNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self = self, self.running else { return }
            self.note("locked")
        }
    }

    private var location: RunLocation {
        if let l = loc { return l }
        let l = RunLocation()
        l.onLocations = { [weak self] ls in self?.received(ls) }
        l.onError = { [weak self] e in self?.failed(e) }
        l.onAccess = { [weak self] a in self?.accessChanged(a) }
        loc = l
        return l
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let l = self.location
            self.lock.lock(); self.fixes.removeAll(); self.error = nil; self.seq = 0; self.total = 0; self.inBackground = 0; self.lastFix = nil; self.events.removeAll(); self.lock.unlock()
            self.observeApp()
            self.started = Date()
            self.running = true
            let auth = l.access
            if auth.isOff {
                self.running = false
                call.resolve(["status": auth.name])
                return
            }
            // "While Using" is enough: updates started on screen carry on in the background with the
            // blue pill showing. "Always" is never asked for (beginRun asks for While Using the first time).
            l.beginRun()
            self.note("start " + auth.name + (UIApplication.shared.backgroundRefreshStatus == .available ? "" : " no-bg-refresh"))
            call.resolve(["status": auth.name])
        }
    }

    // Every fix since the last drain, oldest first, and an error if location was refused or failed.
    // `after`: the highest sequence number the page already has; those fixes are dropped here.
    @objc func drain(_ call: CAPPluginCall) {
        let after = call.getInt("after") ?? -1
        lock.lock()
        fixes.removeAll { ($0["seq"] as? Int ?? 0) <= after }
        let out = fixes
        let err = error
        error = nil
        var diag: [String: Any] = ["total": total, "background": inBackground, "events": events, "kept": fixes.count]
        if let l = lastFix { diag["lastFix"] = (l.timeIntervalSince1970 * 1000).rounded() }
        lock.unlock()
        var res: [String: Any] = ["fixes": out, "running": running, "diag": diag]
        if let err = err { res["error"] = err }
        call.resolve(res)
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.running = false
            self.loc?.endRun(keepUpdating: false)
            self.note("stop")
            self.lock.lock()
            let out = self.fixes
            self.fixes.removeAll()
            self.lock.unlock()
            call.resolve(["fixes": out])
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let l = self.location
            let res: [String: Any] = ["status": l.access.name, "running": self.running, "precise": l.precise]
            call.resolve(res)
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }

    private func received(_ locations: [CLLocation]) {
        guard running else { return }
        // iOS can hand over several fixes at once in the background: keep all of them.
        let rows: [[String: Any]] = locations.filter { $0.timestamp >= started.addingTimeInterval(-2) && $0.horizontalAccuracy >= 0 }.map { l in
            var r: [String: Any] = [
                "lat": l.coordinate.latitude,
                "lon": l.coordinate.longitude,
                "acc": l.horizontalAccuracy,
                "t": (l.timestamp.timeIntervalSince1970 * 1000).rounded()
            ]
            if l.verticalAccuracy >= 0 { r["alt"] = l.altitude }
            if l.speed >= 0 { r["v"] = l.speed }
            if l.course >= 0 { r["hdg"] = l.course }
            return r
        }
        if rows.isEmpty { return }
        let bg = UIApplication.shared.applicationState != .active
        lock.lock()
        total += rows.count
        if bg { inBackground += rows.count }
        lastFix = Date()
        for var r in rows { seq += 1; r["seq"] = seq; fixes.append(r) }
        if fixes.count > maxKept { fixes.removeFirst(fixes.count - maxKept) }
        lock.unlock()
    }

    // (The transient "no fix yet" is left out by RunLocation; it keeps trying.)
    private func failed(_ err: Error) {
        lock.lock()
        error = (err as? CLError)?.code == .denied ? "denied" : err.localizedDescription
        lock.unlock()
        note("error \((err as NSError).code)")
    }

    // A permission granted mid-drive restarts updates in RunLocation itself.
    private func accessChanged(_ s: LocationAccess) {
        if running { note("auth " + s.name) }
        if s.isOff { lock.lock(); error = "denied"; lock.unlock() }
    }
}
