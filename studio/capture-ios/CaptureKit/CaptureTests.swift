import XCTest

/// Runs one capture plan in one language against ANY app installed in the
/// simulator. The app's own Xcode project is never touched: this bundle has no
/// target application and launches the app by bundle identifier.
/// Started by studio/tools/capture-ios.ts, which passes the plan path in STUDIO_PLAN.
final class CaptureTests: XCTestCase {
    struct Plan: Decodable {
        var bundleId: String
        var out: String
        var launchArguments: [String]
        var launchEnvironment: [String: String]
        var scenes: [Scene]
        var timeout: Double?
    }

    struct Scene: Decodable {
        var name: String
        var relaunch: Bool?
        var steps: [Step]?
        var settle: Double?
        /// Extra anchors by name, for apps without accessibility identifiers.
        var anchors: [String: Selector]?
    }

    struct Selector: Decodable {
        var id: String?
        var label: String?
        var contains: String?
        var type: String?
        var index: Int?

        init(from decoder: Decoder) throws {
            if let text = try? decoder.singleValueContainer().decode(String.self) {
                id = text
                return
            }
            let c = try decoder.container(keyedBy: Keys.self)
            id = try c.decodeIfPresent(String.self, forKey: .id)
            label = try c.decodeIfPresent(String.self, forKey: .label)
            contains = try c.decodeIfPresent(String.self, forKey: .contains)
            type = try c.decodeIfPresent(String.self, forKey: .type)
            index = try c.decodeIfPresent(Int.self, forKey: .index)
        }

        enum Keys: String, CodingKey { case id, label, contains, type, index }

        var text: String {
            [id.map { "id \"\($0)\"" }, label.map { "label \"\($0)\"" }, contains.map { "containing \"\($0)\"" }, type.map { "type \($0)" }, index.map { "index \($0)" }]
                .compactMap { $0 }.joined(separator: ", ")
        }
    }

    struct Step: Decodable {
        var tap: Selector?
        var press: Selector?
        var wait: Selector?
        var pause: Double?
        var type: String?
        var into: Selector?
        var swipe: String?
        var on: Selector?
        var scrollTo: Selector?
        var back: Bool?
        var open: String?
        var alert: String?
        /// Skip the step instead of failing when the element is not there.
        var optional: Bool?
    }

    struct Failure: Error { var message: String }

    private var plan: Plan!
    private var app: XCUIApplication!
    private var done: [String] = []

    override func setUp() { continueAfterFailure = false }

    @MainActor
    func testCapture() throws {
        let path = try XCTUnwrap(ProcessInfo.processInfo.environment["STUDIO_PLAN"], "STUDIO_PLAN is missing")
        plan = try JSONDecoder().decode(Plan.self, from: Data(contentsOf: URL(fileURLWithPath: path)))
        XCUIDevice.shared.orientation = .portrait
        app = XCUIApplication(bundleIdentifier: plan.bundleId)
        app.launchArguments = plan.launchArguments
        app.launchEnvironment = plan.launchEnvironment
        app.launch()

        for scene in plan.scenes {
            do {
                if scene.relaunch == true {
                    app.terminate()
                    app.launch()
                }
                for (i, step) in (scene.steps ?? []).enumerated() {
                    do { try run(step) } catch let e as Failure {
                        if step.optional == true { continue }
                        throw Failure(message: "scene \"\(scene.name)\", step \(i + 1): \(e.message)")
                    }
                }
                rest(scene.settle ?? 1)
                try capture(scene)
                done.append(scene.name)
            } catch let e as Failure {
                try? XCUIScreen.main.screenshot().pngRepresentation.write(to: file("debug/\(scene.name)-failed.png"))
                try? tree().write(to: file("debug/\(scene.name)-failed.txt"), atomically: true, encoding: .utf8)
                try result(error: e.message, scene: scene.name)
                XCTFail(e.message)
                return
            }
        }
        try result(error: nil, scene: nil)
    }

    // MARK: Steps

    @MainActor
    private func run(_ step: Step) throws {
        let timeout = step.optional == true ? 2 : (plan.timeout ?? 10)
        if let s = step.tap { try find(s, timeout).tapAnyway() }
        if let s = step.press { try find(s, timeout).press(forDuration: 1.2) }
        if let s = step.wait { _ = try find(s, timeout) }
        if let s = step.scrollTo { try scroll(to: s) }
        if let direction = step.swipe {
            let target: XCUIElement = try step.on.map { try find($0, timeout) } ?? app
            switch direction {
            case "up": target.swipeUp()
            case "down": target.swipeDown()
            case "left": target.swipeLeft()
            case "right": target.swipeRight()
            default: throw Failure(message: "unknown swipe \"\(direction)\": use up, down, left or right")
            }
        }
        if let text = step.type {
            if let s = step.into { try find(s, timeout).tapAnyway() }
            app.typeText(text)
        }
        if step.back == true {
            let button = app.navigationBars.buttons.element(boundBy: 0)
            guard button.waitForExistence(timeout: timeout) else { throw Failure(message: "no back button in a navigation bar") }
            button.tapAnyway()
        }
        if let link = step.open {
            guard let url = URL(string: link) else { throw Failure(message: "invalid URL \(link)") }
            app.open(url)
        }
        if let answer = step.alert {
            // System alerts (notifications, location…) belong to SpringBoard; in-app ones to the app.
            let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            let alert = board.alerts.firstMatch.waitForExistence(timeout: timeout) ? board.alerts.firstMatch : app.alerts.firstMatch
            guard alert.exists else { throw Failure(message: "no alert on screen") }
            let buttons = alert.buttons
            // Apple puts the refusal first and the permission last; location has it in the middle.
            let index = answer == "deny" ? (buttons.count > 2 ? buttons.count - 1 : 0) : (buttons.count > 2 ? 1 : buttons.count - 1)
            buttons.element(boundBy: max(0, index)).tap()
        }
        if let seconds = step.pause { rest(seconds) }
    }

    @MainActor
    private func query(_ s: Selector) throws -> XCUIElement {
        var parts: [NSPredicate] = []
        if let id = s.id { parts.append(NSPredicate(format: "identifier == %@", id)) }
        if let label = s.label { parts.append(NSPredicate(format: "label == %@", label)) }
        if let text = s.contains { parts.append(NSPredicate(format: "label CONTAINS[c] %@", text)) }
        let kind = try elementType(s.type)
        let all = app.descendants(matching: kind)
        return (parts.isEmpty ? all : all.matching(NSCompoundPredicate(andPredicateWithSubpredicates: parts))).element(boundBy: s.index ?? 0)
    }

    @MainActor
    private func find(_ s: Selector, _ timeout: Double) throws -> XCUIElement {
        let element = try query(s)
        guard element.waitForExistence(timeout: timeout) else { throw Failure(message: "element not found: \(s.text)") }
        return element
    }

    @MainActor
    private func scroll(to s: Selector) throws {
        let element = try query(s)
        for _ in 0..<12 {
            if element.exists && element.isHittable { return }
            app.swipeUp(velocity: .slow)
        }
        throw Failure(message: "element not reached by scrolling: \(s.text)")
    }

    private func rest(_ seconds: Double) {
        _ = XCTWaiter.wait(for: [XCTestExpectation(description: "rest")], timeout: seconds)
    }

    // MARK: Output

    private func file(_ relative: String) -> URL {
        let url = URL(fileURLWithPath: plan.out).appendingPathComponent(relative)
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        return url
    }

    /// PNG and, at the same moment, the boxes of the app's elements: anchors for
    /// cutouts that follow an element in every language.
    @MainActor
    private func capture(_ scene: Scene) throws {
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: file("\(scene.name).png"))
        guard let root = try? app.snapshot() else { throw Failure(message: "the app is not running (did it crash?)") }
        let screen = root.frame
        let nodes = flatten(root)
        var anchors: [String: [String: Double]] = [:]
        func add(_ name: String, _ f: CGRect) {
            guard anchors[name] == nil, !f.isEmpty, f.intersects(screen) else { return }
            anchors[name] = ["x": f.minX - screen.minX, "y": f.minY - screen.minY, "w": f.width, "h": f.height]
        }
        for (name, s) in scene.anchors ?? [:] {
            guard let match = try nodes.matching(s, type: elementType(s.type)) else { throw Failure(message: "anchor \"\(name)\" not found: \(s.text)") }
            add(name, match.frame)
        }
        // SwiftUI internals and navigation bars (identified by their translated title) are useless.
        // Small images carry the name of their SF Symbol as identifier.
        for n in nodes where !n.identifier.isEmpty && !n.identifier.hasPrefix("_") && n.elementType != .navigationBar {
            if n.elementType == .image && n.frame.width < 40 { continue }
            // Whole-screen containers and system overlays are not pieces to lift.
            if n.frame == screen || n.frame.width > screen.width { continue }
            add(n.identifier, n.frame)
        }
        let payload: [String: Any] = ["space": ["width": screen.width, "height": screen.height], "anchors": anchors]
        try JSONSerialization.data(withJSONObject: payload, options: [.prettyPrinted, .sortedKeys]).write(to: file("\(scene.name).json"))
        try tree(nodes).write(to: file("debug/\(scene.name).txt"), atomically: true, encoding: .utf8)
    }

    @MainActor
    private func tree() -> String { (try? app.snapshot()).map { tree(flatten($0)) } ?? "The app is not running." }

    /// One line per useful element: what a plan can select.
    private func tree(_ nodes: [XCUIElementSnapshot]) -> String {
        nodes.filter { !$0.identifier.isEmpty || !$0.label.isEmpty }.map { n in
            let f = n.frame
            return "\(typeName(n.elementType)) id=\"\(n.identifier)\" label=\"\(n.label.replacingOccurrences(of: "\n", with: " "))\" x=\(Int(f.minX)) y=\(Int(f.minY)) w=\(Int(f.width)) h=\(Int(f.height))"
        }.joined(separator: "\n") + "\n"
    }

    private func flatten(_ s: XCUIElementSnapshot) -> [XCUIElementSnapshot] { [s] + s.children.flatMap(flatten) }

    private func result(error: String?, scene: String?) throws {
        var r: [String: Any] = ["scenes": done]
        if let error { r["error"] = error }
        if let scene { r["failedScene"] = scene }
        try JSONSerialization.data(withJSONObject: r).write(to: file("debug/result.json"))
    }
}

private let types: [(String, XCUIElement.ElementType)] = [
    ("button", .button), ("cell", .cell), ("text", .staticText), ("image", .image), ("textField", .textField), ("secureTextField", .secureTextField),
    ("searchField", .searchField), ("textView", .textView), ("switch", .switch), ("slider", .slider), ("tab", .tab), ("tabBar", .tabBar), ("link", .link),
    ("scrollView", .scrollView), ("table", .table), ("collectionView", .collectionView), ("segmentedControl", .segmentedControl), ("picker", .picker),
    ("pickerWheel", .pickerWheel), ("navigationBar", .navigationBar), ("alert", .alert), ("sheet", .sheet), ("webView", .webView), ("map", .map), ("other", .other),
]

private func typeName(_ type: XCUIElement.ElementType) -> String { types.first { $0.1 == type }?.0 ?? "element\(type.rawValue)" }

private func elementType(_ name: String?) throws -> XCUIElement.ElementType {
    guard let name else { return .any }
    guard let type = types.first(where: { $0.0 == name })?.1 else {
        throw CaptureTests.Failure(message: "unknown type \"\(name)\": use \(types.map(\.0).joined(separator: ", "))")
    }
    return type
}

private extension Array where Element == XCUIElementSnapshot {
    func matching(_ s: CaptureTests.Selector, type: XCUIElement.ElementType) -> XCUIElementSnapshot? {
        let found = filter { n in
            (type == .any || n.elementType == type) && (s.id == nil || n.identifier == s.id) && (s.label == nil || n.label == s.label)
                && (s.contains == nil || n.label.localizedCaseInsensitiveContains(s.contains!))
        }
        let i = s.index ?? 0
        return found.indices.contains(i) ? found[i] : nil
    }
}

private extension XCUIElement {
    /// A SwiftUI element covered by an overlay may not be "hittable" while its center is.
    func tapAnyway() {
        if isHittable { tap() } else { coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
    }
}
