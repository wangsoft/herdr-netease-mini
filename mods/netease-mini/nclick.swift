// Finds NeteaseMusic's main window and clicks inside it, at points relative to its top-left corner.
//   nclick frame              -> {"x":..,"y":..,"w":..,"h":..}
//   nclick click X Y [X Y...]  -> brings NetEase forward, clicks each point in turn, puts the mouse back
// Build: swiftc -O nclick.swift -o nclick   (needs Accessibility permission to post clicks)
import AppKit
import CoreGraphics

let bundle = "com.netease.163music"

func fail(_ message: String) -> Never {
  print("{\"ok\":false,\"error\":\"\(message)\"}")
  exit(1)
}

// The main window's frame in global points, read through Accessibility
// (CGWindowList does not list NetEase's main window).
func mainWindow() -> CGRect {
  guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first else {
    fail("网易云音乐没有运行")
  }
  let ax = AXUIElementCreateApplication(app.processIdentifier)
  var value: CFTypeRef?
  AXUIElementCopyAttributeValue(ax, kAXWindowsAttribute as CFString, &value)
  let frames = ((value as? [AXUIElement]) ?? []).compactMap { w -> CGRect? in
    var pos: CFTypeRef?, size: CFTypeRef?
    AXUIElementCopyAttributeValue(w, kAXPositionAttribute as CFString, &pos)
    AXUIElementCopyAttributeValue(w, kAXSizeAttribute as CFString, &size)
    var p = CGPoint.zero, s = CGSize.zero
    guard let pos = pos, let size = size,
          AXValueGetValue(pos as! AXValue, .cgPoint, &p), AXValueGetValue(size as! AXValue, .cgSize, &s) else { return nil }
    return s.width > 600 && s.height > 400 ? CGRect(origin: p, size: s) : nil
  }
  guard let biggest = frames.max(by: { $0.width * $0.height < $1.width * $1.height }) else {
    fail("找不到网易云音乐的主窗口")
  }
  return biggest
}

func click(_ p: CGPoint) {
  let src = CGEventSource(stateID: .hidSystemState)
  for type in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
    CGEvent(mouseEventSource: src, mouseType: type, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
    usleep(type == .mouseMoved ? 120_000 : 40_000)
  }
}

let args = CommandLine.arguments.dropFirst()
switch args.first {
case "frame":
  let w = mainWindow()
  print("{\"ok\":true,\"x\":\(w.minX),\"y\":\(w.minY),\"w\":\(w.width),\"h\":\(w.height)}")
case "click":
  let numbers = args.dropFirst().compactMap { Double($0) }
  guard numbers.count >= 2, numbers.count % 2 == 0 else { fail("用法: nclick click X Y [X Y...]") }
  guard AXIsProcessTrusted() else { fail("需要辅助功能权限") }
  NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first?.activate()
  usleep(500_000)
  let w = mainWindow()
  let back = CGEvent(source: nil)?.location
  for i in stride(from: 0, to: numbers.count, by: 2) {
    click(CGPoint(x: w.minX + numbers[i], y: w.minY + numbers[i + 1]))
    usleep(900_000) // let the page change before the next click
  }
  if let back = back { CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: back, mouseButton: .left)?.post(tap: .cghidEventTap) }
  print("{\"ok\":true}")
default:
  fail("用法: nclick frame | nclick click X Y [X Y...]")
}
