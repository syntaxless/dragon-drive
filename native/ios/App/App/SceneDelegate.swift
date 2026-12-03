import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    // The "Start drive" Quick Action (long-press the app icon) goes to the page through PageCommand (DriveIntents.swift).

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = DDBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

        if let item = connectionOptions.shortcutItem {
            runQuickAction(item)
        }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(runQuickAction(shortcutItem))
    }

    @discardableResult
    private func runQuickAction(_ item: UIApplicationShortcutItem) -> Bool {
        guard item.type.hasSuffix(".start-drive") else { return false }
        PageCommand.send("start")
        return true
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // dragondrive://drive is a tap on the drive's Live Activity (lock screen, Dynamic Island): opening the app is
        // all it asks for, so it isn't passed on to the page. Other links go to Capacitor as before.
        let rest = URLContexts.filter { $0.url.scheme != "dragondrive" }
        if rest.isEmpty { return }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: rest)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// Capacitor's view controller plus the plugins that live in the app target (DriveRecorder.swift, GoPros.swift).
class DDBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DriveRecorderPlugin())
        bridge?.registerPluginInstance(GoProPlugin())
        // Screenshot mode for App Store pictures: `xcrun simctl launch <device> com.itschefff.dragondrive -demo <view>`
        // (feed, drive, runs, live, routes, plan, you, garage, share). The page then shows a fixed example world and
        // never reads or writes this phone's data (demoWorld in app.html). A normal launch has no -demo argument.
        if let view = UserDefaults.standard.string(forKey: "demo") {
            let safe = view.filter { $0.isLetter }
            let script = WKUserScript(source: "window.ddDemo=\"\(safe)\";", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView?.configuration.userContentController.addUserScript(script)
        }
    }
}
