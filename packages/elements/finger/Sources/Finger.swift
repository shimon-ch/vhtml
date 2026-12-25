import XCTest

/// 一時的な確認用。/tmp/finger/next.json に書かれた指の操作を、順に Safari へ送る
final class Finger: XCTestCase {
  struct Step: Decodable {
    let id: Int
    let kind: String
    let x: Double
    let y: Double
    let x2: Double
    let y2: Double
  }

  @MainActor
  func testFollow() throws {
    let folder = URL(fileURLWithPath: "/tmp/finger")
    let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    safari.activate()
    let origin = safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
    try Data("ok".utf8).write(to: folder.appendingPathComponent("ready"))
    var last = 0
    let limit = Date().addingTimeInterval(15 * 60)
    while Date() < limit {
      guard
        let data = try? Data(contentsOf: folder.appendingPathComponent("next.json")),
        let step = try? JSONDecoder().decode(Step.self, from: data),
        step.id > last
      else {
        RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        continue
      }
      last = step.id
      let from = origin.withOffset(CGVector(dx: step.x, dy: step.y))
      switch step.kind {
      case "tap":
        from.tap()
      case "drag":
        let to = origin.withOffset(CGVector(dx: step.x2, dy: step.y2))
        from.press(forDuration: 0.02, thenDragTo: to, withVelocity: .fast, thenHoldForDuration: 0)
      default:
        return
      }
      try Data("ok".utf8).write(to: folder.appendingPathComponent("done-\(step.id)"))
    }
  }
}
