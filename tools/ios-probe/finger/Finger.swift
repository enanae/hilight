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
      if let tick = tickOverTheKeyboard() { tick.tap() } else { answer = Answer(ok: false, error: "no tick over the keyboard", found: names()) }
    case "close-tips":
      closeTips()
    case "turn":
      XCUIDevice.shared.orientation = order.text == "side" ? .landscapeLeft : .portrait
    case "leave":
      XCUIDevice.shared.press(.home)
    case "come-back":
      safari.activate()
    case "look":
      answer.found = names()
    case "keyboard":
      // A keyboard on its way out is still there, below the screen.
      let keyboard = safari.keyboards.firstMatch
      if keyboard.exists, keyboard.frame.minY < safari.frame.maxY { answer.keyboard = numbers(keyboard.frame) }
    default:
      answer = Answer(ok: false, error: "unknown action \(order.action)")
    }
    return answer
  }

  /// Safari's own tick (Done) in the bar over the keyboard. The keyboard has a key of the same name, which types.
  private func tickOverTheKeyboard() -> XCUIElement? {
    let top = safari.keyboards.firstMatch.frame.minY
    let named = safari.buttons.matching(NSPredicate(format: "label ==[c] 'done' OR label ==[c] 'selected' OR label ==[c] 'checkmark'"))
    return named.allElementsBoundByIndex.last { $0.frame.midY < top && $0.frame.midY > top - 120 }
  }

  /// Safari's tips for a new phone lie over the page until they are closed.
  private func closeTips() {
    let tip = safari.staticTexts.matching(NSPredicate(format: "label CONTAINS 'View Bookmarks'")).firstMatch
    guard tip.waitForExistence(timeout: 5) else { return }
    // Its cross is at the right of the first line.
    let close = safari.buttons.matching(NSPredicate(format: "label ==[c] 'close'")).allElementsBoundByIndex.first { abs($0.frame.minY - tip.frame.minY) < 40 }
    if let close { close.tap() } else { point(tip.frame.maxX + 14, tip.frame.minY + 8).tap() }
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
