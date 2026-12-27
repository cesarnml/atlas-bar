// Collapses every group in the Claude desktop app's sidebar if any is open, otherwise expands them all.
// Mods can't reach the sidebar, so this presses its headers through macOS Accessibility.
// With `--look` it presses nothing. Prints how it leaves the sidebar, `open` or `closed`.
// Exits 0 when done, 2 without the permission, 3 when no sidebar is showing, 5 when it didn't move.
import AppKit

alarm(8) // whatever happens, it doesn't outlive this

func get(_ e: AXUIElement, _ key: String) -> AnyObject? {
    var v: AnyObject?
    return AXUIElementCopyAttributeValue(e, key as CFString, &v) == .success ? v : nil
}
func kids(_ e: AXUIElement) -> [AXUIElement] { get(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
func role(_ e: AXUIElement) -> String? { get(e, kAXRoleAttribute) as? String }
func canPress(_ e: AXUIElement) -> Bool {
    var names: CFArray?
    AXUIElementCopyActionNames(e, &names)
    return (names as? [String])?.contains(kAXPressAction) == true
}
func isOpen(_ e: AXUIElement) -> Bool { (get(e, "AXExpanded") as? NSNumber)?.boolValue == true }

/// Everything inside that fits, without looking inside one that does.
var looked = 0 // elements seen by the current look
func all(in top: AXUIElement, where fits: (AXUIElement) -> Bool) -> [AXUIElement] {
    var out: [AXUIElement] = [], queue = [top], i = 0
    while i < queue.count, i < 6000 {
        let e = queue[i]
        i += 1
        looked += 1
        if fits(e) { out.append(e) } else { queue += kids(e) }
    }
    return out
}

guard AXIsProcessTrusted() else { exit(2) }
guard let claude = NSRunningApplication.runningApplications(withBundleIdentifier: "com.anthropic.claudefordesktop").first else { exit(3) }
let app = AXUIElementCreateApplication(claude.processIdentifier)
AXUIElementSetMessagingTimeout(app, 0.5)

/// The headers in the window you're in.
func headers() -> [AXUIElement] {
    guard let w = get(app, kAXFocusedWindowAttribute) ?? get(app, kAXMainWindowAttribute), CFGetTypeID(w) == AXUIElementGetTypeID() else { return [] }
    return all(in: w as! AXUIElement) { (get($0, "AXDOMClassList") as? [String])?.contains("dframe-sidebar") == true }
        .flatMap { all(in: $0) { role($0) == "AXHeading" } }
        .compactMap { kids($0).first { role($0) == "AXButton" } }
}

// The app describes its page only once asked to. Off again after: it costs the app work.
let manual = "AXManualAccessibility"
let was = get(app, manual) as? Bool == true
if !was { AXUIElementSetAttributeValue(app, manual as CFString, kCFBooleanTrue) }

// The headers are there at once but take about 2 seconds to become pressable. Before that a press does nothing,
// and says it worked. Good once all can be pressed and the same number comes out twice.
// A page that is there three times without a sidebar has it closed: stop, and press nothing.
var found: [AXUIElement] = [], last = -1, without = 0
let start = Date()
while Date().timeIntervalSince(start) < 5 {
    looked = 0
    found = headers()
    if !found.isEmpty, found.count == last, found.allSatisfy(canPress) { break }
    last = found.count
    without = found.isEmpty && looked > 100 ? without + 1 : 0
    if without == 3 { break }
    usleep(80_000)
}
func finish(_ code: Int32) -> Never {
    if !was { AXUIElementSetAttributeValue(app, manual as CFString, kCFBooleanFalse) }
    exit(code)
}
if found.isEmpty { finish(3) }
if !found.allSatisfy(canPress) { finish(5) }
let open = found.filter(isOpen)
if CommandLine.arguments.contains("--look") {
    print(open.isEmpty ? "closed" : "open")
    finish(0)
}
for h in open.isEmpty ? found : open { AXUIElementPerformAction(h, kAXPressAction as CFString) }
for _ in 0..<20 {
    usleep(50_000)
    if headers().contains(where: isOpen) == open.isEmpty {
        print(open.isEmpty ? "open" : "closed")
        finish(0)
    }
}
finish(5)
