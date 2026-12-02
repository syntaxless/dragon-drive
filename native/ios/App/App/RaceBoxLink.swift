import Foundation
import UIKit
import CoreBluetooth
import TurboloserKit

// The RaceBox connection, in native code, so a RaceBox drive can start, record and finish with the phone locked.
// Since build 15 the Bluetooth work is TurboloserKit's GPSLink (the same code Dyno Logger uses); this file keeps the
// interface DriveRecorder, the Siri intents and the page already use.
//
// Why it is native: the web app's JavaScript is paused whenever the app is not on screen, and with Siri or the car
// screen it is often never on screen. CoreBluetooth in the app itself keeps working off screen thanks to the
// "bluetooth-central" background mode: iOS wakes the app for every notification the RaceBox sends.
//
// - The RaceBox is the one the page last connected (bleMem "racebox" in app.html, sent here with config). A
//   remembered device is reconnected by its id (no scan, no picker). A connect request never times out on iOS, so if
//   the RaceBox is off or out of range the request waits and iOS connects (and wakes the app) as soon as it shows up.
// - While a drive is recording, a dropped link is asked for again at once, the same way.
// - The central (DDBluetooth) has a restore identifier, so if iOS ends the app in the background during a RaceBox
//   drive (to free memory), it relaunches it when the RaceBox sends data, and DriveRecorder carries on the same drive.
// - The page holds the link too while the app is on screen (to show the device status before a drive); that hold
//   lapses in the background so a RaceBox left on doesn't keep the app awake when no drive is recording.
// - Messages are the RaceBox "Data Message" (UBX frame, class 0xFF id 0x01, 80-byte payload), decoded by the kit
//   with the same offsets as makeUbxParser() in app.html.

// The app's one Bluetooth central for the RaceBox and the GoPros, and where their devices are remembered.
enum DDBluetooth {
    // Kept from the RaceBox link's own central, so iOS restores the same connections after an update.
    static let central = BluetoothCentral(restoreIdentifier: "dd.racebox")
    static let store = RememberedDevices(key: "dd.devices")
}

final class RaceBoxLink {
    static let shared = RaceBoxLink()
    // userInfo: status() of the link. Posted on a state change and at most once a second otherwise.
    static let changed = Notification.Name("DDRaceBoxChanged")

    enum Power { case unknown, on, off, unauthorized, unsupported }

    struct Device { var id: UUID; var name: String }

    // One reading from the RaceBox (only when it has a valid 2D or 3D fix).
    struct Reading {
        var t: Double, lat: Double, lon: Double, alt: Double, acc: Double, v: Double, hdg: Double, gx: Double, gy: Double
    }

    var onReading: ((Reading) -> Void)?
    // Who wants the link up: a recording drive, and the page while it is on screen.
    var driveHold: Bool { get { link.runHold } set { link.runHold = newValue } }
    var pageHold: Bool { get { link.screenHold } set { link.screenHold = newValue } }

    private let link: GPSLink
    private var lastG: (x: Double, y: Double) = (.nan, .nan)
    private let memKey = "dd.racebox.device"

    private init() {
        // Build 14 and earlier kept the device as ["id", "name"] under dd.racebox.device.
        let store = DDBluetooth.store
        if let d = UserDefaults.standard.dictionary(forKey: memKey), let s = d["id"] as? String, let id = UUID(uuidString: s) {
            store.remember(.init(id: id, role: GPSLink.role, name: d["name"] as? String ?? "", extra: ["kind": "raceBox"]), single: true)
            UserDefaults.standard.removeObject(forKey: memKey)
        }
        link = GPSLink(central: DDBluetooth.central, store: store)
        link.onRaceBox = { [weak self] m in self?.lastG = (m.gx, m.gy) }
        link.onFix = { [weak self] f in
            guard let self = self else { return }
            let r = Reading(t: (f.time.timeIntervalSince1970 * 1000).rounded(), lat: f.latitude, lon: f.longitude,
                            alt: f.altitude ?? .nan, acc: f.accuracy ?? .nan, v: f.speed ?? 0, hdg: f.course ?? .nan,
                            gx: self.lastG.x, gy: self.lastG.y)
            self.onReading?(r)
        }
        link.onChange = { [weak self] in
            guard let self = self else { return }
            NotificationCenter.default.post(name: RaceBoxLink.changed, object: nil, userInfo: self.status())
        }
    }

    // MARK: the remembered device

    var remembered: Device? { link.remembered.map { Device(id: $0.id, name: $0.name) } }

    // The page's choice (its device picker, or bleMem on launch). A different device drops the old link.
    func remember(id: String, name: String) {
        guard let u = UUID(uuidString: id) else { return }
        if link.remembered?.id == u && link.remembered?.name == name { return }
        link.remember(id: u, name: name, kind: .raceBox)
    }

    var name: String { let n = remembered?.name ?? ""; return n.isEmpty ? "RaceBox" : n }

    // MARK: Bluetooth on or off

    var power: Power {
        switch DDBluetooth.central.power {
        case .on: return .on
        case .off: return .off
        case .unauthorized: return .unauthorized
        case .unsupported: return .unsupported
        default: return .unknown
        }
    }

    // Has the user ever allowed Bluetooth for the app (the page's first connect asks)? Off screen iOS can't ask.
    var authorized: Bool { BluetoothAccess.current == .allowed }

    // The locked-start rule shared with Dyno Logger (TurboloserKit's DeviceStart).
    var startCheck: DeviceStart {
        DeviceStart.check(remembered: remembered != nil, access: BluetoothAccess.current, power: DDBluetooth.central.power)
    }

    // Creates the central (once) and answers when its state is known, or after `timeout` seconds.
    func ready(timeout: Double = 3, _ done: @escaping (Power) -> Void) {
        DDBluetooth.central.ready(timeout: timeout) { [weak self] _ in done(self?.power ?? .unknown) }
    }

    @MainActor
    func whenReady(timeout: Double = 3) async -> Power {
        await withCheckedContinuation { c in ready(timeout: timeout) { c.resume(returning: $0) } }
    }

    // Called at launch when iOS relaunched the app for Bluetooth (state restoration): the central must exist at once.
    func setUp() { DDBluetooth.central.setUp() }

    // MARK: status for the page and the recorder

    var state: String { link.state.rawValue }
    var connected: Bool { link.connected }

    func status() -> [String: Any] {
        var d: [String: Any] = ["state": link.state.rawValue, "name": name, "fix": link.hasFix, "hz": Int(link.rate.rounded()),
                                "remembered": remembered != nil, "authorized": authorized]
        if let r = remembered { d["id"] = r.id.uuidString }
        if let s = link.satellites { d["sats"] = s }
        if let b = link.battery { d["battery"] = b }
        if let l = link.lastData { d["lastData"] = (l.timeIntervalSince1970 * 1000).rounded() }
        return d
    }
}
