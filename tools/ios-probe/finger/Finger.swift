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
    case "double-tap":
      point(order.x, order.y).doubleTap()
    case "hold":
      point(order.x, order.y).press(forDuration: order.seconds ?? 0.8)
    case "drag":
      point(order.x, order.y).press(forDuration: order.seconds ?? 0.02, thenDragTo: point(order.toX, order.toY), withVelocity: .fast, thenHoldForDuration: 0)
    case "type":
      if safari.keyboards.firstMatch.waitForExistence(timeout: 5) {
        safari.typeText(order.text ?? "")
      } else {
        answer = Answer(ok: false, error: "the keyboard is not open")
      }
    case "close-keyboard":
      if let tick = tickOverTheKeyboard() { point(tick.midX, tick.midY).tap() } else { answer = Answer(ok: false, error: "no tick over the keyboard", found: names()) }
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
    case "look":
      answer.found = names()
    case "keyboard":
      // A keyboard on its way out is still there, below the screen.
      if let place = keyboardPlace(), place.minY < safari.frame.maxY { answer.keyboard = numbers(place) }
    default:
      answer = Answer(ok: false, error: "unknown action \(order.action)")
    }
    return answer
  }

  /// Where the keyboard is, if there is one. A snapshot, as it can go while it is looked at (see below).
  private func keyboardPlace() -> CGRect? {
    let keyboard = safari.keyboards.firstMatch
    return keyboard.exists ? (try? keyboard.snapshot())?.frame : nil
  }

  /// The place of Safari's own tick (Done) in the bar over the keyboard. The keyboard has a key of the same name, which
  /// types. Keys come and go while they are looked at: asking a key that has just gone for its frame ends the whole
  /// test, a snapshot of it only fails (26 Dec 2026).
  private func tickOverTheKeyboard() -> CGRect? {
    guard let top = keyboardPlace()?.minY else { return nil }
    let named = safari.buttons.matching(NSPredicate(format: "label ==[c] 'done' OR label ==[c] 'selected' OR label ==[c] 'checkmark'"))
    let places = named.allElementsBoundByIndex.compactMap { (try? $0.snapshot())?.frame }
    return places.last { $0.midY < top && $0.midY > top - 120 }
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

  /// The names of the buttons outside the page, to find what this version of iOS calls them.
  private func names() -> [String] {
    safari.buttons.allElementsBoundByIndex.prefix(60).map { "\($0.label)|\($0.identifier)" }
  }
}
