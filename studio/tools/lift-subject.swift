// Lifts the subject of a photo with Vision (macOS 14+), all locally.
// Usage: lift-subject <input> <output.png>
// Writes a PNG with a transparent background, cropped around the subject, and
// prints {"width":…,"height":…,"instances":…} on stdout. Exits with 2 if it finds no subject.

import AppKit
import CoreImage
import Foundation
import Vision

func fail(_ message: String, code: Int32 = 1) -> Never {
    FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
    exit(code)
}

let args = CommandLine.arguments
guard args.count == 3 else { fail("Usage: lift-subject <input> <output.png>") }
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])

guard let source = CIImage(contentsOf: input, options: [.applyOrientationProperty: true]) else { fail("The image cannot be read: \(input.path)") }

let request = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(ciImage: source, options: [:])
do {
    try handler.perform([request])
} catch {
    fail("Vision could not analyze the image: \(error.localizedDescription)")
}
guard let result = request.results?.first, !result.allInstances.isEmpty else { fail("No subject found", code: 2) }

let buffer: CVPixelBuffer
do {
    buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
} catch {
    fail("The subject could not be cut out: \(error.localizedDescription)")
}

let image = CIImage(cvPixelBuffer: buffer)
let context = CIContext()
guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { fail("The sRGB color space is not available") }
do {
    try context.writePNGRepresentation(of: image, to: output, format: .RGBA8, colorSpace: space, options: [:])
} catch {
    fail("The image could not be written: \(error.localizedDescription)")
}
print("{\"width\":\(Int(image.extent.width)),\"height\":\(Int(image.extent.height)),\"instances\":\(result.allInstances.count)}")
