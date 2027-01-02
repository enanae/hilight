import ObjectiveC
import XCTest

/// The hand of a probe in the iPhone simulator: real taps, holds, swipes, typing and turns in Safari, which a script in
/// the page cannot make. Safari enlarges the page, opens its keyboard and moves its bars only for these.
///
/// The probe's server (server.mjs) writes each order as a file, order-<n>.json, in the folder FINGER_FOLDER; the answer
/// goes beside it as answer-<n>.json. A program in the simulator reads and writes the Mac's own files. Places are in
/// points of the screen: the page works them out (page.js).
final class Finger: XCTestCase {
  private struct Order: Decodable {
    let action: String
    var x: Double?
    var y: Double?
    var toX: Double?
    var toY: Double?
    var seconds: Double?
    var text: String?
  }

  private struct Answer: Encodable {
    var ok = true
    var error: String?
    var keyboard: [Double]?
    var found: [String]?
  }

  private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  /// Places on the screen are taken from the Home Screen's app, which covers it all. Taken from Safari, each touch first
  /// waited 10 to 15 seconds for a list of everything on a page of a long book (26 Dec 2026).
  private let screen = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private var tipIsClosed = false
  private var folder = URL(fileURLWithPath: "/")

  func testFollowsTheProbe() throws {
    continueAfterFailure = true
    AnimationWait.leaveOut()
    folder = URL(fileURLWithPath: try XCTUnwrap(ProcessInfo.processInfo.environment["FINGER_FOLDER"]))
    try Data().write(to: folder.appendingPathComponent("ready"))
    var number = 1
    var waitedSince = Date()
    while Date().timeIntervalSince(waitedSince) < 600 {
      let asked = folder.appendingPathComponent("order-\(number).json")
      guard let data = try? Data(contentsOf: asked) else {
        Thread.sleep(forTimeInterval: 0.05)
        continue
      }
      let order = try JSONDecoder().decode(Order.self, from: data)
      let answer = order.action == "end" ? Answer() : follow(order)
      try JSONEncoder().encode(answer).write(to: folder.appendingPathComponent("answer-\(number).json"), options: .atomic)
      if order.action == "end" { return }
      number += 1
      waitedSince = Date()
    }
  }

  private func follow(_ order: Order) -> Answer {
    var answer = Answer()
    switch order.action {
    case "tap":
      point(order.x, order.y).tap()
    case "hold":
      point(order.x, order.y).press(forDuration: order.seconds ?? 0.8)
    case "drag":
      point(order.x, order.y).press(forDuration: order.seconds ?? 0.02, thenDragTo: point(order.toX, order.toY), withVelocity: .fast, thenHoldForDuration: 0)
    case "type":
      // A Mac under load can take more than 5 seconds to bring the keyboard up (27 Dec 2026).
      if safari.keyboards.firstMatch.waitForExistence(timeout: 30) {
        safari.typeText(order.text ?? "")
      } else {
        answer = Answer(ok: false, error: "the keyboard is not open")
      }
    case "close-keyboard":
      if let tick = keyboardShown()?.tick { point(tick.midX, tick.midY).tap() } else { answer = Answer(ok: false, error: "no tick over the keyboard") }
    case "close-tips":
      closeTips()
    case "close-tab":
      answer = order.text == "overview" ? closeTabInOverview() : closeTabFromMenu()
    case "turn":
      // Turned again to the way it is, the simulator sometimes never answered (26 Dec 2026).
      let wanted: UIDeviceOrientation = order.text == "side" ? .landscapeLeft : .portrait
      if XCUIDevice.shared.orientation != wanted { XCUIDevice.shared.orientation = wanted }
    case "leave":
      XCUIDevice.shared.press(.home)
    case "come-back":
      safari.activate()
    case "leave-and-come-back":
      // In one order: a page out of sight can be put to sleep before it asks to be shown again (27 Dec 2026).
      XCUIDevice.shared.press(.home)
      Thread.sleep(forTimeInterval: order.seconds ?? 4)
      safari.activate()
    case "open-from-home-screen":
      // One order for both: iOS can put Safari's page to sleep as soon as the icon is there, and it asks for nothing more
      // (28 Dec 2026).
      answer = addToHomeScreen()
      if answer.ok { answer = openIcon("HiLight") }
    case "open-icon":
      // The app was closed by the server: iOS then shows the page of the Home Screen that its icon is on.
      answer = openIcon("HiLight")
    case "look":
      answer.found = names()
    case "keyboard":
      // A keyboard on its way out is still there, below the screen.
      if let place = keyboardShown()?.place, place.minY < safari.frame.maxY { answer.keyboard = numbers(place) }
    default:
      answer = Answer(ok: false, error: "unknown action \(order.action)")
    }
    return answer
  }

  /// Where the keyboard is, and Safari's own tick (Done) in the bar over it. The keyboard has a key of the same name,
  /// which types, so only a tick above the keys counts.
  ///
  /// Read from one picture of all that Safari shows. Keys come and go while the keyboard opens and closes, and asking
  /// one that has just gone for its place ended the whole test, three runs in a row (26 Dec 2026).
  private func keyboardShown() -> (place: CGRect, tick: CGRect?)? {
    guard let shown = try? safari.snapshot() else { return nil }
    let all = everything(in: shown)
    guard let place = all.first(where: { $0.elementType == .keyboard && $0.frame.width > 0 })?.frame else { return nil }
    // Counted from the corner of the upright phone, also while the phone is on its side.
    let onItsSide = place.height > place.width
    let keyboard = onItsSide ? turned(place) : place
    let ticks = all.filter { $0.elementType == .button && ["done", "selected", "checkmark"].contains($0.label.lowercased()) }
      .map { onItsSide ? turned($0.frame) : $0.frame }
    return (keyboard, ticks.last { $0.midY < keyboard.minY && $0.midY > keyboard.minY - 120 })
  }

  private func everything(in shown: XCUIElementSnapshot) -> [XCUIElementSnapshot] {
    [shown] + shown.children.flatMap { everything(in: $0) }
  }

  /// A place counted on the upright phone, as it is seen with the phone on its side.
  private func turned(_ place: CGRect) -> CGRect {
    CGRect(x: place.minY, y: safari.frame.height - place.maxX, width: place.height, height: place.width)
  }

  /// In the middle of the address bar, which has no place in the page.
  private var addressBar: XCUICoordinate { point(safari.frame.midX, safari.frame.maxY - 58) }

  /// The address bar held, and "Close This Tab" in the menu that opens.
  private func closeTabFromMenu() -> Answer {
    addressBar.press(forDuration: 1.2)
    let close = safari.buttons.matching(NSPredicate(format: "label ==[c] 'close this tab' OR label ==[c] 'close tab'")).firstMatch
    guard close.waitForExistence(timeout: 5) else { return Answer(ok: false, error: "no Close This Tab in the menu", found: names()) }
    close.tap()
    return Answer()
  }

  /// The address bar pushed up shows all tabs; the cross of the last one, the tab opened last, closes it, and a tap on
  /// the tab that is left opens that.
  private func closeTabInOverview() -> Answer {
    addressBar.press(forDuration: 0.05, thenDragTo: point(safari.frame.midX, safari.frame.midY), withVelocity: .default, thenHoldForDuration: 0.3)
    Thread.sleep(forTimeInterval: 2)
    let crosses = safari.buttons.matching(NSPredicate(format: "label ==[c] 'close' OR label ==[c] 'close tab'")).allElementsBoundByIndex
    guard crosses.count > 1, let cross = crosses.last else { return Answer(ok: false, error: "not two tabs with a cross", found: names()) }
    cross.tap()
    Thread.sleep(forTimeInterval: 1.5)
    let left = crosses[0].frame
    point(left.midX - 40, left.midY + 100).tap()
    return Answer()
  }

  /// Safari's share menu, "Add to Home Screen" and "Add". Where the address bar is small, Share is in the menu beside it.
  private func addToHomeScreen() -> Answer {
    if !press(["Share"], within: 3) {
      guard press(["More", "Page Menu"], within: 5), press(["Share"], within: 5) else { return missing("Share") }
    }
    let row = ["Add to Home Screen"]
    var found = press(row, within: 5)
    for _ in 0..<4 where !found {
      point(screen.frame.midX, screen.frame.maxY - 120).press(forDuration: 0.05, thenDragTo: point(screen.frame.midX, screen.frame.midY - 200))
      found = press(row, within: 2) || (press(["View More"], within: 1) && press(row, within: 3))
    }
    guard found else {
      picture("share-menu")
      return missing("Add to Home Screen")
    }
    // "Add" is grey until the name and the picture have come, some seconds after the sheet.
    let add = safari.buttons["Add"].firstMatch
    guard add.waitForExistence(timeout: 15) else { return missing("Add") }
    // Each question takes up to two seconds, so the first yes ends them.
    let latest = Date().addingTimeInterval(45)
    while !add.isEnabled && Date() < latest { Thread.sleep(forTimeInterval: 1) }
    picture("add-sheet")
    // Asked of the Home Screen, not of Safari: once Safari is out of sight, each question to it takes half a minute.
    for _ in 0..<3 {
      point(add.frame.midX, add.frame.midY).tap()
      Thread.sleep(forTimeInterval: 5)
      if screen.icons["HiLight"].firstMatch.exists { break }
    }
    picture("after-add")
    return Answer()
  }

  /// The icon stands on the page of the Home Screen that iOS shows after "Add"; the Home button would leave that page.
  private func openIcon(_ name: String) -> Answer {
    let icon = screen.icons[name].firstMatch
    guard icon.waitForExistence(timeout: 30) else { return Answer(ok: false, error: "no icon \(name)") }
    let place = icon.frame
    guard screen.frame.contains(place) else { return Answer(ok: false, error: "the icon is on another page, at \(place)") }
    point(place.midX, place.midY).tap()
    Thread.sleep(forTimeInterval: 8)
    picture("opened")
    return Answer()
  }

  /// Presses the first thing on screen with one of these names, if there is one before the time is out.
  private func press(_ labels: [String], within seconds: Double) -> Bool {
    let named = safari.descendants(matching: .any).matching(NSPredicate(format: "label IN[c] %@ OR identifier IN[c] %@", labels, labels))
    guard named.firstMatch.waitForExistence(timeout: seconds) else { return false }
    let place = placeAtRest(named.firstMatch)
    guard screen.frame.contains(CGPoint(x: place.midX, y: place.midY)), place.width > 0 else { return false }
    point(place.midX, place.midY).tap()
    Thread.sleep(forTimeInterval: 1.5)
    return true
  }

  /// A sheet or a menu is on its way in for a moment: pressed then, the finger touches what lies under it.
  private func placeAtRest(_ element: XCUIElement) -> CGRect {
    var place = element.frame
    for _ in 0..<8 {
      Thread.sleep(forTimeInterval: 0.6)
      guard element.exists, element.frame != place else { break }
      place = element.frame
    }
    return place
  }

  /// What is on the screen now, among the probe's pictures, for a step that a page cannot see.
  private func picture(_ name: String) {
    let file = folder.deletingLastPathComponent().appendingPathComponent("hand-\(name).png")
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: file)
  }

  private func missing(_ what: String) -> Answer { Answer(ok: false, error: "no \(what)", found: names()) }

  /// Safari's tip for a new phone lies over the page until it is closed; it comes once. Only the first match is asked
  /// for: going through every button took over a minute on a page of a book, longer than the page waits (26 Dec 2026).
  private func closeTips() {
    guard !tipIsClosed else { return }
    let cross = safari.buttons.matching(identifier: "xmark.circle.fill").firstMatch
    guard cross.waitForExistence(timeout: 5) else { return }
    point(cross.frame.midX, cross.frame.midY).tap()
    tipIsClosed = true
  }

  private func point(_ x: Double?, _ y: Double?) -> XCUICoordinate {
    screen.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x ?? 0, dy: y ?? 0))
  }

  private func numbers(_ frame: CGRect) -> [Double] {
    [frame.minX, frame.minY, frame.width, frame.height].map { Double($0) }
  }

  /// The names of all buttons and rows, to find what this version of iOS calls them. Read from one picture of all that
  /// Safari shows: asked one by one, a button that had just gone ended the whole test (27 Dec 2026).
  private func names() -> [String] {
    guard let shown = try? safari.snapshot() else { return [] }
    return everything(in: shown).filter { [.button, .cell, .switch].contains($0.elementType) }.prefix(60).map { "\($0.label)|\($0.identifier)" }
  }
}

/// XCTest waits before every touch until the app has told it that all animations have ended. Safari's word of that was
/// lost once, and each touch then took a minute: 30 minutes went by on three of twelve fields (28 Dec 2026). The page
/// waits itself until what it touches stands still (page.js, atRest), so only the rest of XCTest's wait is kept. XCTest
/// has no setting for this; WebDriverAgent replaces the same method.
private enum AnimationWait {
  private typealias Wait = @convention(c) (AnyObject, Selector, Bool) -> Void
  private typealias WaitForEvent = @convention(c) (AnyObject, Selector, Bool, Bool) -> Void

  static func leaveOut() {
    let app: AnyClass? = NSClassFromString("XCUIApplicationProcess")
    let wait = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:")
    let waitForEvent = NSSelectorFromString("waitForQuiescenceIncludingAnimationsIdle:isPreEvent:")
    if let method = class_getInstanceMethod(app, wait) {
      let original = unsafeBitCast(method_getImplementation(method), to: Wait.self)
      let withoutAnimations: @convention(block) (AnyObject, Bool) -> Void = { process, _ in original(process, wait, false) }
      method_setImplementation(method, imp_implementationWithBlock(withoutAnimations))
    } else if let method = class_getInstanceMethod(app, waitForEvent) {
      let original = unsafeBitCast(method_getImplementation(method), to: WaitForEvent.self)
      let withoutAnimations: @convention(block) (AnyObject, Bool, Bool) -> Void = { process, _, isPreEvent in
        original(process, waitForEvent, false, isPreEvent)
      }
      method_setImplementation(method, imp_implementationWithBlock(withoutAnimations))
    } else {
      print("The wait for animations could not be left out: this XCTest has no such method.")
    }
  }
}
