#if DEBUG
import WebKit

/// Simulator tests: a pretend camera (the simulator has none), and the JavaScript in PROMPTER_TEST_JS, whose console output goes to stdout.
enum TestHooks {
    private static let js = ProcessInfo.processInfo.environment["PROMPTER_TEST_JS"]

    final class Log: NSObject, WKScriptMessageHandler {
        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { print("PAGE", m.body); fflush(stdout) }
    }

    static func prepare(_ c: WKWebViewConfiguration) {
        guard js != nil else { return }
        #if targetEnvironment(simulator)
        c.preferences.setValue(true, forKey: "mockCaptureDevicesEnabled")
        #endif
        c.userContentController.add(Log(), name: "log")
        c.userContentController.addUserScript(WKUserScript(source: """
            for(const k of['log','warn','error'])console[k]=(...a)=>webkit.messageHandlers.log.postMessage(k+': '+a.map(String).join(' '));
            addEventListener('error',e=>console.error(e.message));addEventListener('unhandledrejection',e=>console.error('rejected',e.reason));
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    static func run(_ w: WKWebView) {
        if let js = js { w.evaluateJavaScript("(async()=>{\(js)})().catch(e=>console.error('test',e));0") }
    }
}
#endif
