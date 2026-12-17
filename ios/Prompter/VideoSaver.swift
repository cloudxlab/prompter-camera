import Photos
import WebKit

/// Writes a video that the page sends in pieces, then adds it to Photos. Replies "" or a message to show.
final class VideoSaver: NSObject, WKScriptMessageHandlerWithReply {
    private var file: URL?
    private var out: FileHandle?

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.securityOrigin.protocol == BundleFiles.scheme, let b = m.body as? [String: String] else { return replyHandler("Try again.", nil) }
        switch b["do"] {
        case "begin":
            drop()
            let ext = (b["mime"] ?? "").contains("webm") ? "webm" : "mp4"
            let name = (b["name"] ?? "Take").components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined(separator: " ")
            let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).deletingPathExtension + "." + ext)
            FileManager.default.createFile(atPath: u.path, contents: nil)
            out = try? FileHandle(forWritingTo: u)
            file = u
            replyHandler(out == nil ? "Check that the phone has free space." : "", nil)
        case "chunk":
            do {
                guard let out = out, let d = Data(base64Encoded: b["data"] ?? "") else { return replyHandler("Try again.", nil) }
                try out.write(contentsOf: d)
                replyHandler("", nil)
            } catch {
                drop()
                replyHandler("Check that the phone has free space.", nil)
            }
        case "end":
            guard let u = file else { return replyHandler("Try again.", nil) }
            try? out?.close()
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { s in
                guard s == .authorized || s == .limited else {
                    return DispatchQueue.main.async { self.drop(); replyHandler("Allow Photos for Prompter Camera in the Settings app, then try again.", nil) }
                }
                PHPhotoLibrary.shared().performChanges({
                    let o = PHAssetResourceCreationOptions()
                    o.originalFilename = u.lastPathComponent
                    PHAssetCreationRequest.forAsset().addResource(with: .video, fileURL: u, options: o)
                }) { ok, _ in
                    DispatchQueue.main.async { self.drop(); replyHandler(ok ? "" : "Photos didn’t accept it.", nil) }
                }
            }
        default:
            replyHandler("Try again.", nil)
        }
    }

    private func drop() {
        try? out?.close()
        if let f = file { try? FileManager.default.removeItem(at: f) }
        out = nil
        file = nil
    }
}
