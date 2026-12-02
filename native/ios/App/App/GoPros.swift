import Foundation
import UIKit
import CoreBluetooth
import Capacitor
import TurboloserKit

// GoPro control: paired GoPros start recording when a drive starts and stop when it ends, with the phone locked too.
//
// It uses GoPro's published Bluetooth API, Open GoPro (https://gopro.github.io/OpenGoPro), which HERO9 Black (firmware
// 1.70 or later), HERO10, HERO11, HERO11 Mini, HERO12, HERO13, MAX 2 and the MISSION and LIT cameras support. Older
// GoPros don't have it. Only Bluetooth is used, never the camera's Wi-Fi, so the phone stays on its own network and the
// video stays on the camera's card: the existing GoPro import links it to the drive afterwards.
//
// Why it is native: a drive Siri or the car screen starts with the phone locked never runs the page's JavaScript, so
// the drive recorder (DriveRecorder.swift) calls drive(on:) here whenever a drive starts or ends, whoever started it.
// iOS lets the app use Bluetooth in the background ("bluetooth-central" in Info.plist) and the drive's location
// updates keep the app running, so the keep-alive and status checks below carry on with the screen off.
//
// - Pairing (once per camera, on screen): the camera has to be in its pairing mode. Its characteristics are encrypted,
//   so subscribing to them makes iOS show its own Bluetooth pairing request, and iOS keeps the bond after that.
// - A drive starts: every paired camera with "Record with drives" on is connected. A camera that is asleep but still
//   advertising (for 8 hours after it goes to sleep, per Open GoPro) wakes up when it is connected. iOS keeps a
//   connection attempt open with no time limit, so a camera that is off and turned on later in the drive connects then
//   and starts recording. Once it is not busy and not already encoding, Set Shutter on.
// - During the drive: Keep Alive and a status query every 3 s (battery, remaining video, encoding, overheating). A
//   camera that drops out (range, battery) is reconnected and, if it stopped, started again: that makes a new clip.
// - Paused from the car screen (CarPlay's GoPro row, or anything that posts "DDGoProCommand"): Set Shutter off but
//   stay connected for the rest of the drive (keep-alive and status go on), so resuming is one Set Shutter on and
//   a new clip. Every drive starts unpaused.
// - The drive ends: Set Shutter off, then Sleep if "Turn the GoPros off after a drive" is on, then disconnect. iOS gives
//   the app a background task for this, because location stops with the drive and the app may be suspended soon after.
//
// Since build 15 all of this is TurboloserKit's GoProFleet (the same code Dyno Logger uses, built from this file):
// the Bluetooth, the Open GoPro messages and each camera's decisions (GoProCamera, tested on Linux in the kit). This
// file keeps the interface the page, the recorder and the car screen already use, and the settings it kept before.

final class GoPros: NSObject {
    static let shared = GoPros()
    static let changed = Notification.Name("DDGoProChanged")
    static let command = Notification.Name("DDGoProCommand")

    private let fleet = GoProFleet(central: DDBluetooth.central, store: DDBluetooth.store, keyPrefix: "dd.gopro")
    private var booted = false

    override init() {
        super.init()
        // The car screen (CarPlay plugin, a separate package that can't import this file) talks by name:
        // ["action": "film" | "pause" | "state"]. The answer is the usual DDGoProChanged state.
        NotificationCenter.default.addObserver(forName: GoPros.command, object: nil, queue: .main) { [weak self] n in
            switch n.userInfo?["action"] as? String {
            case "film": self?.setPaused(false)
            case "pause": self?.setPaused(true)
            default: self?.publish()
            }
        }
        fleet.onChange = { [weak self] in self?.publish() }
    }

    // MARK: launch

    // AppDelegate, on every launch. Bluetooth starts only when a camera has been paired, so nobody without a GoPro gets
    // a Bluetooth permission prompt from this.
    func boot() {
        if booted { return }
        booted = true
        // Build 14 and earlier kept the cameras as a list of dictionaries under dd.gopro.cams.
        let old = "dd.gopro.cams"
        for d in (UserDefaults.standard.array(forKey: old) as? [[String: Any]]) ?? [] {
            guard let s = d["id"] as? String, let id = UUID(uuidString: s) else { continue }
            DDBluetooth.store.remember(.init(id: id, role: GoProFleet.role, name: d["name"] as? String ?? "GoPro",
                                             extra: ["model": d["model"] as? String ?? "", "firmware": d["firmware"] as? String ?? "",
                                                     "auto": (d["auto"] as? Bool ?? true) ? "true" : "false"]), single: false)
        }
        UserDefaults.standard.removeObject(forKey: old)
        fleet.boot()
    }

    var sleepAfter: Bool {
        get { fleet.sleepAfter }
        set { fleet.sleepAfter = newValue }
    }

    // MARK: the drive

    // From DriveRecorder whenever a drive starts or ends (its own, or a Bluetooth drive the page runs).
    func drive(on: Bool) {
        DispatchQueue.main.async { self.fleet.run(on: on) }
    }

    // Stop or start filming for the rest of the drive, from the car screen. Only during a drive.
    func setPaused(_ p: Bool) { fleet.setPaused(p) }

    // The page asks which cameras filmed which drive (by time) to note it on the drive.
    func sessions() -> [[String: Any]] {
        fleet.sessions().map { ["start": ($0.start.timeIntervalSince1970 * 1000).rounded(),
                                "end": ($0.end.timeIntervalSince1970 * 1000).rounded(), "cams": $0.cameras] }
    }

    // MARK: from the page

    func scan() { fleet.scan() }
    func stopScan() { fleet.stopScan() }
    func pair(_ id: UUID) -> Bool { fleet.pair(id) }
    func check(_ id: UUID, test: Bool) { fleet.check(id, test: test) }
    func setAuto(_ id: UUID, _ on: Bool) { fleet.setAuto(id, on) }
    func forget(_ id: UUID) { fleet.forget(id) }

    // MARK: state for the page

    func state() -> [String: Any] {
        let list = fleet.cameras.map { c -> [String: Any] in
            var d: [String: Any] = ["id": c.id.uuidString, "name": c.label, "auto": c.auto, "state": c.state.rawValue,
                                    "note": c.note, "firmware": c.firmware]
            if let b = c.battery { d["battery"] = b }
            if let v = c.videoLeft { d["videoLeft"] = v }
            return d
        }
        let found = fleet.found.map { ["id": $0.id.uuidString, "name": $0.name, "rssi": $0.rssi] as [String: Any] }
        var bt = "unknown"
        if DDBluetooth.central.manager != nil {
            switch DDBluetooth.central.power {
            case .on: bt = "on"
            case .off: bt = "off"
            case .unauthorized: bt = "denied"
            case .unsupported: bt = "unsupported"
            default: bt = "unknown"
            }
        }
        return ["cams": list, "found": found, "scanning": fleet.scanning, "pairing": fleet.pairing.map(\.uuidString),
                "sleepAfter": fleet.sleepAfter, "drive": fleet.runOn, "paused": fleet.paused, "bluetooth": bt,
                "pairNote": fleet.pairNote]
    }

    private func publish() {
        let s = state()
        DispatchQueue.main.async { NotificationCenter.default.post(name: GoPros.changed, object: nil, userInfo: s) }
    }
}

// The page's side. Registered on the bridge by DDBridgeViewController (SceneDelegate.swift).
@objc(GoProPlugin)
public class GoProPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GoProPlugin"
    public let jsName = "GoPro"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopScan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pair", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAuto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSleepAfter", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sessions", returnType: CAPPluginReturnPromise)
    ]
    private var g: GoPros { GoPros.shared }

    override public func load() {
        NotificationCenter.default.addObserver(forName: GoPros.changed, object: nil, queue: .main) { [weak self] n in
            var d: [String: Any] = [:]
            for (k, v) in n.userInfo ?? [:] { if let k = k as? String { d[k] = v } }
            self?.notifyListeners("state", data: d)
        }
    }

    private func uuid(_ call: CAPPluginCall) -> UUID? { UUID(uuidString: call.getString("id") ?? "") }

    @objc func state(_ call: CAPPluginCall) { DispatchQueue.main.async { call.resolve(self.g.state()) } }
    @objc func scan(_ call: CAPPluginCall) { DispatchQueue.main.async { self.g.scan(); call.resolve() } }
    @objc func stopScan(_ call: CAPPluginCall) { DispatchQueue.main.async { self.g.stopScan(); call.resolve() } }
    @objc func pair(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let id = self.uuid(call), self.g.pair(id) else { call.reject("not found"); return }
            call.resolve()
        }
    }
    @objc func check(_ call: CAPPluginCall) {
        DispatchQueue.main.async { if let id = self.uuid(call) { self.g.check(id, test: call.getBool("test") ?? false) }; call.resolve() }
    }
    @objc func setAuto(_ call: CAPPluginCall) {
        DispatchQueue.main.async { if let id = self.uuid(call) { self.g.setAuto(id, call.getBool("on") ?? true) }; call.resolve() }
    }
    @objc func setSleepAfter(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.g.sleepAfter = call.getBool("on") ?? false; call.resolve() }
    }
    @objc func forget(_ call: CAPPluginCall) {
        DispatchQueue.main.async { if let id = self.uuid(call) { self.g.forget(id) }; call.resolve() }
    }
    @objc func sessions(_ call: CAPPluginCall) { DispatchQueue.main.async { call.resolve(["sessions": self.g.sessions()]) } }
}
