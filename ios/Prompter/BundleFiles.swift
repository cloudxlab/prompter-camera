import Foundation
import WebKit

/// Serves the app's own copy of the web files as prompter://app/…
final class BundleFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "prompter"
    static let origin = "prompter://app"
    private static let types = ["index.html": "text/html; charset=utf-8", "vosk.js": "text/javascript; charset=utf-8",
                                "model.bin": "application/octet-stream", "icon-192.png": "image/png", "fonts.css": "text/css; charset=utf-8"]

    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let type = url.pathExtension == "woff2" ? "font/woff2" : Self.types[url.lastPathComponent],
              let file = Bundle.main.url(forResource: url.lastPathComponent, withExtension: nil),
              let data = try? Data(contentsOf: file, options: .alwaysMapped) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                        headerFields: ["Content-Type": type, "Content-Length": String(data.count), "Access-Control-Allow-Origin": "*"])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}
