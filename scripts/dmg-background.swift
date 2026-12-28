import AppKit

// Keep the full-size logo behind Finder's icons and labels at 7% opacity.
guard let logo = NSImage(contentsOfFile: "electron/assets/coral-white.png") else {
    fatalError("Cannot load the Coral logo")
}
let bounds = NSRect(origin: .zero, size: logo.size)
let canvas = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(bounds.width),
    pixelsHigh: Int(bounds.height), bitsPerSample: 8, samplesPerPixel: 4,
    hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: canvas)
NSColor.white.setFill()
bounds.fill()
logo.draw(in: bounds, from: .zero, operation: .sourceOver, fraction: 0.07)
try canvas.representation(using: .png, properties: [:])!
    .write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
