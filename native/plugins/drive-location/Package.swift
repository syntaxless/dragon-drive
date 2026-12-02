// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "DragonDriveLocation",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "DragonDriveLocation",
            targets: ["DriveLocationPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0"),
        // The same requirement as the app target's (App.xcodeproj), so Xcode resolves one copy.
        .package(url: "https://github.com/syntaxless/turboloser-kit", revision: "2d06f3c88f4865990b60a147bf10bafbde4c727e")
    ],
    targets: [
        .target(
            name: "DriveLocationPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "TurboloserKit", package: "turboloser-kit")
            ],
            path: "ios/Sources/DriveLocationPlugin")
    ]
)
