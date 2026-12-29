// Writes the pictures of a film as PNG files, leaving out each that is the same as the one before (server.mjs, /probe/film).
//   swift film-pictures.swift <film> <start of the files' names>
import AVFoundation
import CoreImage

let film = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
let name = CommandLine.arguments[2]
/// The log holds only so much.
let mostPictures = 40
let track = film.tracks(withMediaType: .video)[0]
let reader = try AVAssetReader(asset: film)
let output = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(output)
reader.startReading()

let context = CIContext()
/// A small grey copy, to compare by: the film's own noise is lost in it, a line of text that moved is not.
func small(_ image: CIImage) -> [UInt8] {
  let size = 128
  let scaled = image.transformed(by: CGAffineTransform(scaleX: CGFloat(size) / image.extent.width, y: CGFloat(size) / image.extent.height))
  var bytes = [UInt8](repeating: 0, count: size * size * 4)
  context.render(scaled, toBitmap: &bytes, rowBytes: size * 4, bounds: CGRect(x: 0, y: 0, width: size, height: size), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
  return bytes
}

var last: [UInt8] = []
var written = 0
while written < mostPictures, let sample = output.copyNextSampleBuffer() {
  guard let pixels = CMSampleBufferGetImageBuffer(sample) else { continue }
  let image = CIImage(cvPixelBuffer: pixels)
  let now = small(image)
  let changed = zip(now, last).filter { abs(Int($0) - Int($1)) > 24 }.count
  if !last.isEmpty && changed < 12 { continue }
  last = now
  written += 1
  let ms = Int(CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample)) * 1000)
  let file = URL(fileURLWithPath: "\(name)-\(String(format: "%06d", ms))ms.png")
  try context.writePNGRepresentation(of: image, to: file, format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
}
