import SwiftUI
import CryptoKit
import UniformTypeIdentifiers
import WebKit
import Photos

@main
struct MarkdownEditorApp: App {
    @AppStorage("interfaceLanguage") private var preference = ""

    var body: some Scene {
        WindowGroup {
            let language = InterfaceLanguage(preference: preference)
            LibraryView(language: language, preference: $preference)
                .environment(\.locale, language.locale)
                .environment(\.layoutDirection, language.isRTL ? .rightToLeft : .leftToRight)
        }
    }
}

struct LibraryView: View {
    let language: InterfaceLanguage
    @Binding var preference: String
    @State private var choosingLanguage = false
    @AppStorage("lastFile") private var lastFile = ""
    @State private var renameTarget: URL?
    @State private var newName = ""
    @AppStorage("manualNames") private var manualNames = Data()
    @State private var files: [URL] = []
    @State private var current: URL?
    @State private var text = ""
    @State private var editing = false
    @State private var sharedImage: SharedImage?
    @State private var savedToPhotos = false
    @State private var needsPhotoAccess = false
    @State private var exporting = false
    @State private var importing = false
    @State private var errorMessage: String?
    @Environment(\.scenePhase) private var phase
    @FocusState private var focused: Bool
    private let folder = URL.documentsDirectory

    @AppStorage("sidebarWidth") private var sidebarWidth = 280.0
    @AppStorage("sidebarVisible") private var sidebarVisible = true
    @GestureState private var drag: CGFloat = 0
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var welcomeURL: URL { folder.appendingPathComponent("Welcome to Bo Markdown.md") }

    private func ensureWelcome() throws {
        guard let source = Bundle.main.url(forResource: "Welcome", withExtension: "md", subdirectory: "Preview") else { return }
        if FileManager.default.fileExists(atPath: welcomeURL.path) {
            let previous = try Data(contentsOf: welcomeURL)
            let digest = SHA256.hash(data: previous).map { String(format: "%02x", $0) }.joined()
            guard digest == "593c070c0d300b8616d9a7e3b2ee34f25dfc90fe043e35e033a1d3f02c4e42cd" else { return }
            try Data(contentsOf: source).write(to: welcomeURL, options: .atomic)
        } else {
            try Data(contentsOf: source).write(to: welcomeURL, options: .withoutOverwriting)
        }
    }

    private var compact: Bool { sizeClass == .compact }

    private func resizeDelta(_ value: DragGesture.Value) -> CGFloat {
        language.isRTL ? -value.translation.width : value.translation.width
    }

    var body: some View {
        GeometryReader { geometry in
            let width = min(max(200, sidebarWidth + drag), geometry.size.width * (compact ? 0.86 : 0.45))
            ZStack(alignment: .leading) {
                document
                    .padding(.leading, sidebarVisible && !compact ? width : 0)
                if sidebarVisible {
                    if compact {
                        Color.black.opacity(0.24).ignoresSafeArea()
                            .onTapGesture { sidebarVisible = false }
                    }
                    List(files, id: \.self) { url in
                        Button {
                            attempt {
                                if url != current { try open(url) }
                                if compact { sidebarVisible = false }
                            }
                        } label: {
                            FileRow(url: url, liveText: url == current ? text : nil)
                        }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button(language("Rename"), systemImage: "pencil") {
                                newName = url.deletingPathExtension().lastPathComponent
                                renameTarget = url
                            }
                        }
                        .listRowBackground(url == current ? Color.accentColor.opacity(0.14) : Color.clear)
                    }
                    .listStyle(.plain)
                    .safeAreaInset(edge: .bottom, spacing: 0) {
                        Button {
                            attempt {
                                try ensureWelcome()
                                if current != welcomeURL { try open(welcomeURL) }
                                if compact { sidebarVisible = false }
                            }
                        } label: {
                            Label("Welcome to Bo Markdown", systemImage: "book")
                                .font(.subheadline.weight(.medium))
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding()
                        }
                        .background(current == welcomeURL ? Color.accentColor.opacity(0.14) : Color(uiColor: .secondarySystemBackground))
                        .overlay(alignment: .top) { Divider() }
                    }
                    .safeAreaInset(edge: .top) {
                        HStack {
                            Text(language(UIDevice.current.userInterfaceIdiom == .pad ? "On My iPad" : "On My iPhone"))
                                .font(.headline)
                                .lineLimit(2)
                                .minimumScaleFactor(0.8)
                            Spacer()
                            Button(language("Language"), systemImage: "globe") { choosingLanguage = true }
                                .labelStyle(.iconOnly)
                            Button(language("Hide sidebar"), systemImage: "sidebar.leading") { sidebarVisible = false }
                                .labelStyle(.iconOnly)
                        }.padding().background(.bar)
                    }
                    .background(Color(uiColor: .systemBackground))
                    .overlay(alignment: .trailing) {
                        Capsule().fill(.secondary).frame(width: 4, height: 42)
                            .frame(width: 20).frame(maxHeight: .infinity)
                            .contentShape(Rectangle())
                            .gesture(DragGesture(coordinateSpace: .global)
                                .updating($drag) { value, state, _ in state = resizeDelta(value) }
                                .onEnded { value in
                                    let target = sidebarWidth + resizeDelta(value)
                                    if target < 145 { sidebarVisible = false }
                                    else { sidebarWidth = min(max(200, target), geometry.size.width * (compact ? 0.86 : 0.45)) }
                                })
                    }
                    .frame(width: width)
                    .transition(.move(edge: .leading))
                }
            }
        }
        .onAppear {
            guard current == nil else { return }
            attempt {
                try ensureWelcome()
                try refresh()
                let selected = files.first { $0.lastPathComponent == lastFile }
                try open(lastFile == welcomeURL.lastPathComponent ? welcomeURL : (selected ?? files.first ?? welcomeURL))
                #if targetEnvironment(simulator)
                editing = ProcessInfo.processInfo.arguments.contains("-OpenEditor")
                #endif
            }
        }
        .onChange(of: phase) { _, value in
            if value != .active && editing { attempt { try save() } }
        }
        .task(id: text) {
            guard editing else { return }
            do { try await Task.sleep(for: .milliseconds(450)) } catch { return }
            if editing { attempt { try save() } }
        }
        .sheet(isPresented: $choosingLanguage) {
            NavigationStack {
                List {
                    languageRow("", name: language("System default"))
                    ForEach(InterfaceLanguage.supported, id: \.self) { code in
                        languageRow(code, name: InterfaceLanguage.nativeName(code))
                    }
                }
                .navigationTitle(language("Language"))
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button(language("Cancel")) { choosingLanguage = false }
                    }
                }
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.plainText, UTType(filenameExtension: "md") ?? .text, UTType(filenameExtension: "markdown") ?? .text]) { result in
            attempt { try importCopy(result.get()) }
        }
        .sheet(item: $sharedImage) { item in
            item.onDisappear { try? FileManager.default.removeItem(at: item.id.deletingLastPathComponent()) }
        }
        .onOpenURL { url in
            if url.isFileURL { attempt { try importCopy(url) } }
        }
        .alert(language("Rename"), isPresented: Binding(get: { renameTarget != nil }, set: { if !$0 { renameTarget = nil } }), presenting: renameTarget) { url in
            TextField(language("File name"), text: $newName)
            Button(language("Cancel"), role: .cancel) {}
            Button(language("Rename")) { attempt { try rename(url) } }
        }
        .alert(language("Saved to Photos"), isPresented: $savedToPhotos) {
            Button(language("OK"), role: .cancel) {}
        }
        .alert(language("Allow adding photos in Settings."), isPresented: $needsPhotoAccess) {
            Button(language("Settings")) {
                if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            }
            Button(language("Cancel"), role: .cancel) {}
        }
        .alert(language("Document error"), isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
            Button(language("OK")) { errorMessage = nil }
        } message: { Text(errorMessage ?? "") }
    }

    private func languageRow(_ code: String, name: String) -> some View {
        Button {
            preference = code
            choosingLanguage = false
        } label: {
            HStack {
                Text(verbatim: name).foregroundStyle(.primary)
                Spacer()
                if preference == code { Image(systemName: "checkmark") }
            }
            .contentShape(Rectangle())
        }
        .accessibilityAddTraits(preference == code ? .isSelected : [])
    }

    private var document: some View {
        NavigationStack {
            Group {
                if editing {
                    TextEditor(text: $text)
                        .font(.system(.body, design: .monospaced))
                        .environment(\.layoutDirection, .leftToRight)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .padding(.horizontal, 12)
                        .focused($focused)
                        .onAppear { focused = true }
                } else if text.isEmpty {
                    ContentUnavailableView(language("Empty document"), systemImage: "doc.text",
                                           description: Text(language("Tap Edit to start writing.")))
                } else {
                    MarkdownPreview(source: text, welcome: current == welcomeURL, language: language.code)
                        .id(current)
                }
            }
            .navigationTitle(current?.deletingPathExtension().lastPathComponent ?? "Bo Markdown")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button(language("Document sidebar"), systemImage: "sidebar.leading") {
                        focused = false
                        sidebarVisible.toggle()
                    }
                    Menu {
                        Button(language("New document"), systemImage: "square.and.pencil") {
                            attempt { try create(language("Untitled"), content: "", edit: true) }
                        }
                        Button(language("Import a copy"), systemImage: "folder") { importing = true }
                        Group {
                            Button(language("Save to Photos"), systemImage: "photo.badge.plus") {
                                exportImage(toPhotos: true)
                            }
                            Button(language("Export image (JPG)"), systemImage: "photo") {
                                exportImage(toPhotos: false)
                            }
                        }.disabled(current == nil || text.isEmpty || exporting)
                        Divider()
                        Button(language("Language"), systemImage: "globe") { choosingLanguage = true }
                    } label: { Label(language("Documents"), systemImage: "folder") }
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if let current, !editing {
                        ShareLink(item: current)
                    }
                    Button {
                        attempt {
                            if editing { try save() }
                            editing.toggle()
                        }
                    } label: {
                        if editing { Text(language("Preview")) }
                        else { Label(language("Edit"), systemImage: "square.and.pencil") }
                    }
                }
            }
        }
    }

    private func exportImage(toPhotos: Bool) {
        guard let current, !exporting else { return }
        focused = false
        exporting = true
        Task { @MainActor [text, language, welcome = current == welcomeURL] in
            defer { exporting = false }
            do {
                if toPhotos {
                    let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
                    guard status == .authorized || status == .limited else {
                        needsPhotoAccess = true
                        return
                    }
                }
                let url = try await ImageExporter().export(text, welcome: welcome,
                    language: language.code, name: current.deletingPathExtension().lastPathComponent)
                if toPhotos {
                    defer { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
                    try await ImageExporter.saveToPhotos(url)
                    savedToPhotos = true
                } else {
                    sharedImage = SharedImage(id: url)
                }
            } catch { errorMessage = error.localizedDescription }
        }
    }

    private func attempt(_ operation: () throws -> Void) {
        do { try operation() } catch { errorMessage = error.localizedDescription }
    }

    private func refresh() throws {
        files = try FileManager.default.contentsOfDirectory(at: folder,
                                                            includingPropertiesForKeys: [.contentModificationDateKey],
                                                            options: .skipsHiddenFiles)
            .filter { $0.pathExtension.lowercased() == "md" && $0 != welcomeURL }
            .sorted {
                let left = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                let right = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                if left != right { return left > right }
                return $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending
            }
    }

    private var fixedNames: Set<String> {
        (try? JSONDecoder().decode(Set<String>.self, from: manualNames)) ?? []
    }

    private func rename(_ url: URL) throws {
        var name = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        if name.lowercased().hasSuffix(".md") { name.removeLast(3) }
        guard !name.isEmpty, !name.hasPrefix("."), !name.contains("/"), !name.contains(":") else {
            throw CocoaError(.fileWriteInvalidFileName)
        }
        let target = folder.appendingPathComponent(name + ".md")
        guard target != url else { return }
        try FileManager.default.moveItem(at: url, to: target)
        var names = fixedNames
        names.remove(url.lastPathComponent)
        names.insert(target.lastPathComponent)
        manualNames = try JSONEncoder().encode(names)
        if current == url {
            current = target
            lastFile = target.lastPathComponent
        }
        try refresh()
    }

    private func save() throws {
        guard let url = current else { return }
        try text.write(to: url, atomically: true, encoding: .utf8)
        let renamed = url == welcomeURL || fixedNames.contains(url.lastPathComponent) ? url : try DocumentNames.rename(url, for: text)
        if renamed != url {
            current = renamed
            lastFile = renamed.lastPathComponent
        }
        try refresh()
    }

    private func open(_ url: URL) throws {
        let reopen = url == current
        if editing { try save() }
        let url = reopen ? (current ?? url) : url
        let content = try String(contentsOf: url, encoding: .utf8)
        editing = false
        current = url
        lastFile = url.lastPathComponent
        text = content
    }

    private func create(_ name: String, content: String, edit: Bool = false) throws {
        let title = DocumentNames.title(content)
        let fallback = DocumentNames.clean(name[...])
        let base = title.isEmpty ? fallback : title
        let url = DocumentNames.available(base.isEmpty ? language("Untitled") : base, in: folder)
        try Data(content.utf8).write(to: url, options: .withoutOverwriting)
        try refresh()
        try open(url)
        editing = edit
    }

    private func importCopy(_ url: URL) throws {
        if url.deletingLastPathComponent().standardizedFileURL == folder.standardizedFileURL {
            try open(url)
            return
        }
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let content = try String(contentsOf: url, encoding: .utf8)
        try create(url.deletingPathExtension().lastPathComponent, content: content)
        // iOS supplies a temporary copy for Open In. Never remove a provider's original.
        let inbox = folder.appendingPathComponent("Inbox", isDirectory: true)
        if url.deletingLastPathComponent().standardizedFileURL == inbox.standardizedFileURL {
            try? FileManager.default.removeItem(at: url)
        }
    }


}

private struct FileRow: View {
    let url: URL
    let liveText: String?
    @State private var excerpt = ""
    @State private var modified: Date?

    var body: some View {
        let lines = (liveText.map { String($0.prefix(1024)) } ?? excerpt)
            .split(whereSeparator: \.isNewline)
        VStack(alignment: .leading, spacing: 5) {
            Text(url.deletingPathExtension().lastPathComponent).font(.headline).lineLimit(1)
            Text(lines.dropFirst(lines.first?.hasPrefix("#") == true ? 1 : 0).joined(separator: " "))
                .font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
            if let modified {
                Text(modified, style: .date).font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
        .task(id: liveText == nil) {
            modified = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
            guard liveText == nil, let file = try? FileHandle(forReadingFrom: url) else { return }
            defer { try? file.close() }
            if let data = try? file.read(upToCount: 4096) {
                excerpt = String(decoding: data, as: UTF8.self)
            }
        }
    }
}

struct MarkdownPreview: UIViewRepresentable {
    let source: String
    let welcome: Bool
    let language: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView()
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.scrollView.alwaysBounceVertical = true
        let root = Bundle.main.bundleURL.appendingPathComponent("Preview")
        view.loadFileURL(root.appendingPathComponent("preview.html"), allowingReadAccessTo: root)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        guard !context.coordinator.hasSource || context.coordinator.source != source ||
                context.coordinator.language != language else { return }
        context.coordinator.language = language
        context.coordinator.hasSource = true
        context.coordinator.welcome = welcome
        context.coordinator.source = source
        if context.coordinator.ready { context.coordinator.render(view) }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var source = ""
        var ready = false
        var language = "en"
        var hasSource = false
        var welcome = false

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            ready = true
            render(webView)
        }

        func render(_ view: WKWebView) {
            view.callAsyncJavaScript("await renderPreview(source, welcome, language); return true",
                                     arguments: ["source": source, "welcome": welcome, "language": language], in: nil, in: .page) { result in
                if case .failure = result {
                    view.callAsyncJavaScript("document.body.innerText = source", arguments: ["source": self.source],
                                             in: nil, in: .page, completionHandler: nil)
                }
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.navigationType == .linkActivated {
                if let url = action.request.url, ["https", "http", "mailto"].contains(url.scheme ?? "") {
                    UIApplication.shared.open(url)
                }
                decisionHandler(.cancel)
            } else {
                decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
            }
        }
    }
}

private struct SharedImage: Identifiable, UIViewControllerRepresentable {
    let id: URL
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [id], applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

@MainActor
private final class ImageExporter: NSObject, WKNavigationDelegate {
    static func saveToPhotos(_ url: URL) async throws {
        try await PHPhotoLibrary.shared().performChanges {
            let request = PHAssetCreationRequest.forAsset()
            request.addResource(with: .photo, fileURL: url, options: nil)
        }
    }

    private var loading: CheckedContinuation<Void, Error>?

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        loading?.resume()
        loading = nil
    }

    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        loading?.resume(throwing: error)
        loading = nil
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        webView(view, didFail: navigation, withError: error)
    }

    func export(_ source: String, welcome: Bool, language: String, name: String) async throws -> URL {
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 640, height: 64))
        view.overrideUserInterfaceStyle = .light
        view.navigationDelegate = self
        let root = Bundle.main.bundleURL.appendingPathComponent("Preview")
        try await withCheckedThrowingContinuation { continuation in
            loading = continuation
            view.loadFileURL(root.appendingPathComponent("preview.html"), allowingReadAccessTo: root)
        }
        // Use the result-bearing callback. The completion-less overload returns Void.
        let result: Any = try await withCheckedThrowingContinuation { continuation in
            view.callAsyncJavaScript("return await renderForJpeg(source, welcome, language)",
                arguments: ["source": source, "welcome": welcome, "language": language], in: nil, in: .page) {
                continuation.resume(with: $0)
            }
        }
        guard let metrics = result as? [NSNumber], metrics.count == 3,
              metrics.allSatisfy({ $0.doubleValue.isFinite && $0.doubleValue > 0 }) else {
            throw CocoaError(.coderReadCorrupt)
        }
        // WKWebView's PDF renderer includes offscreen content at arbitrary resolution.
        let config = WKPDFConfiguration()
        let rect = CGRect(x: 0, y: 0, width: metrics[0].doubleValue, height: metrics[1].doubleValue)
        config.rect = rect
        let data = try await view.pdf(configuration: config)
        guard let provider = CGDataProvider(data: data as CFData),
              let pdf = CGPDFDocument(provider), let page = pdf.page(at: 1) else { throw CocoaError(.fileWriteUnknown) }
        let format = UIGraphicsImageRendererFormat()
        format.opaque = true
        format.scale = metrics[2].doubleValue
        let jpeg = UIGraphicsImageRenderer(size: rect.size, format: format).jpegData(withCompressionQuality: 0.94) { ctx in
            UIColor.white.setFill()
            ctx.fill(rect)
            ctx.cgContext.translateBy(x: 0, y: rect.height)
            ctx.cgContext.scaleBy(x: 1, y: -1)
            ctx.cgContext.drawPDFPage(page)
        }
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let url = directory.appendingPathComponent(name).appendingPathExtension("jpg")
        try jpeg.write(to: url)
        return url
    }
}
