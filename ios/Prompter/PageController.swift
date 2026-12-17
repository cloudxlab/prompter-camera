import UIKit
import WebKit

/// Shows the bundled web app and gives it the camera and microphone.
final class PageController: UIViewController, WKUIDelegate, WKNavigationDelegate {
    private var web: WKWebView!
    private let saver = VideoSaver()

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.setURLSchemeHandler(BundleFiles(), forURLScheme: BundleFiles.scheme)
        c.userContentController.addScriptMessageHandler(saver, contentWorld: .page, name: "prompter")
        #if DEBUG
        TestHooks.prepare(c)
        #endif

        web = WKWebView(frame: .zero, configuration: c)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        web.isInspectable = true
        #endif

        // Below the status bar and camera cut-out, and above the home indicator
        view.backgroundColor = UIColor(red: 29 / 255, green: 28 / 255, blue: 32 / 255, alpha: 1)
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: g.topAnchor), web.bottomAnchor.constraint(equalTo: g.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: g.leadingAnchor), web.trailingAnchor.constraint(equalTo: g.trailingAnchor),
        ])
        web.load(URLRequest(url: URL(string: BundleFiles.origin + "/index.html")!))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
    }

    /// iOS asks the person once for the app. This stops the web view from asking again for the page.
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == BundleFiles.scheme ? .grant : .deny)
    }

    /// Only the bundled page may run here, because it can reach the bridge. Links open in Safari.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if u.scheme == BundleFiles.scheme || u.scheme == "blob" || u.absoluteString == "about:blank" { return decisionHandler(.allow) }
        if u.scheme == "https" { UIApplication.shared.open(u) }
        decisionHandler(.cancel)
    }

    /// iOS can end the page's process when memory runs out. Finished seconds of a take are already stored.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    #if DEBUG
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { TestHooks.run(w) }
    #endif
}
