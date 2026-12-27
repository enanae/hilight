import XCTest

// Parts of XCTest that Apple does not document, as Appium's WebDriverAgent uses them: its own doubleTap() lifts and
// lands so fast that the page often never gets the second touch, and two calls of tap() come a second apart.
@objc private protocol TouchPath {
  @objc(initForTouchAtPoint:offset:) func begun(at point: CGPoint, offset: Double) -> AnyObject
  @objc(liftUpAtOffset:) func liftUp(atOffset offset: Double)
}
@objc private protocol TouchRecord {
  @objc(initWithName:interfaceOrientation:) func named(_ name: NSString, orientation: Int) -> AnyObject
  @objc(addPointerEventPath:) func add(_ path: AnyObject)
}
@objc private protocol TouchMaker {
  @objc(synthesizeEvent:completion:) func make(_ record: AnyObject, completion: @escaping (Bool, NSError?) -> Void)
}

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

  /// Two taps of 0.06 s with `pause` seconds between them, as a person taps twice.
  private func tapTwice(at place: CGPoint, pause: Double) -> Answer {
    let held = 0.06
    guard let emptyRecord = allocated("XCSynthesizedEventRecord"),
      let maker = XCUIDevice.shared.perform(NSSelectorFromString("eventSynthesizer"))?.takeUnretainedValue()
    else { return Answer(ok: false, error: "XCTest has no way to make two taps") }
    let record = unsafeBitCast(emptyRecord, to: TouchRecord.self).named("two taps", orientation: 1)
    for landsAt in [0, held + pause] {
      guard let emptyPath = allocated("XCPointerEventPath") else { return Answer(ok: false, error: "XCTest has no touch paths") }
      let path = unsafeBitCast(emptyPath, to: TouchPath.self).begun(at: place, offset: landsAt)
      unsafeBitCast(path, to: TouchPath.self).liftUp(atOffset: landsAt + held)
      unsafeBitCast(record, to: TouchRecord.self).add(path)
    }
    var answer = Answer(ok: false, error: "the two taps were not made")
    let made = expectation(description: "two taps")
    unsafeBitCast(maker, to: TouchMaker.self).make(record) { ok, error in
      answer = Answer(ok: ok, error: error?.localizedDescription)
      made.fulfill()
    }
    wait(for: [made], timeout: 20)
    return answer
  }

  private func allocated(_ name: String) -> AnyObject? {
    (NSClassFromString(name) as AnyObject?)?.perform(NSSelectorFromString("alloc"))?.takeRetainedValue()
  }

  private func follow(_ order: Order) -> Answer {
    var answer = Answer()
    switch order.action {
    case "tap":
      point(order.x, order.y).tap()
    case "two-taps":
      answer = tapTwice(at: CGPoint(x: order.x ?? 0, y: order.y ?? 0), pause: order.seconds ?? 0.15)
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
