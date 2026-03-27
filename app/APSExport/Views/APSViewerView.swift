import SwiftUI
import WebKit

struct APSViewerView: UIViewRepresentable {
    let jsonString: String

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.preferences.isElementFullscreenEnabled = true
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.isInspectable = true
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.jsonString = jsonString
        let url = URL(string: "https://lab.fhir.at")!
        if webView.url != url {
            webView.load(URLRequest(url: url))
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(jsonString: jsonString)
    }

    class Coordinator: NSObject, WKNavigationDelegate {
        var jsonString: String

        init(jsonString: String) {
            self.jsonString = jsonString
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // Use callAsyncJavaScript to safely pass the JSON without escaping issues
            let js = """
            await new Promise(resolve => setTimeout(resolve, 300));
            const pasteArea = document.getElementById('paste-area');
            const jsonInput = document.getElementById('json-input');
            const parseBtn = document.getElementById('parse-btn');
            if (pasteArea && jsonInput && parseBtn) {
                pasteArea.classList.remove('hidden');
                jsonInput.value = json;
                parseBtn.click();
            }
            return 'ok';
            """

            webView.callAsyncJavaScript(
                js,
                arguments: ["json": jsonString],
                in: nil,
                in: .page
            ) { result in
                if case .failure(let error) = result {
                    print("JS injection failed: \(error)")
                }
            }
        }
    }
}
