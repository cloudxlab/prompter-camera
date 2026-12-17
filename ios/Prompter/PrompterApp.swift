import SwiftUI

@main
struct PrompterApp: App {
    var body: some Scene {
        WindowGroup { Page().ignoresSafeArea() }
    }
}

/// The whole interface is the web app; SwiftUI just hosts its controller.
struct Page: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> PageController { PageController() }
    func updateUIViewController(_ c: PageController, context: Context) {}
}
