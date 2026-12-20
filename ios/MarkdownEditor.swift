import SwiftUI
import CryptoKit
import UniformTypeIdentifiers
import WebKit

@main
struct MarkdownEditorApp: App {
    var body: some Scene {
        WindowGroup { LibraryView() }
    }
}

struct LibraryView: View {
    @AppStorage("lastFile") private var lastFile = ""
    @State private var renameTarget: URL?
    @State private var newName = ""
    @AppStorage("manualNames") private var manualNames = Data()
    @State private var files: [URL] = []
    @State private var current: URL?
    @State private var text = ""
    @State private var editing = false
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
                            Button("重命名", systemImage: "pencil") {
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
                            Text(UIDevice.current.userInterfaceIdiom == .pad ? LocalizedStringKey("iPad 文档") : LocalizedStringKey("本机文档")).font(.headline)
                            Spacer()
                            Button("隐藏", systemImage: "sidebar.left") { sidebarVisible = false }
                                .labelStyle(.iconOnly)
                        }.padding().background(.bar)
                    }
                    .background(Color(uiColor: .systemBackground))
                    .overlay(alignment: .trailing) {
                        Capsule().fill(.secondary).frame(width: 4, height: 42)
                            .frame(width: 20).frame(maxHeight: .infinity)
                            .contentShape(Rectangle())
                            .gesture(DragGesture(coordinateSpace: .global)
                                .updating($drag) { value, state, _ in state = value.translation.width }
                                .onEnded { value in
                                    let target = sidebarWidth + value.translation.width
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
        .fileImporter(isPresented: $importing, allowedContentTypes: [.plainText, UTType(filenameExtension: "md") ?? .text, UTType(filenameExtension: "markdown") ?? .text]) { result in
            attempt { try importCopy(result.get()) }
        }
        .onOpenURL { url in
            if url.isFileURL { attempt { try importCopy(url) } }
        }
        .alert("重命名", isPresented: Binding(get: { renameTarget != nil }, set: { if !$0 { renameTarget = nil } }), presenting: renameTarget) { url in
            TextField("文件名", text: $newName)
            Button("取消", role: .cancel) {}
            Button("重命名") { attempt { try rename(url) } }
        }
        .alert("文档操作失败", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
            Button("好") { errorMessage = nil }
        } message: { Text(errorMessage ?? "") }
    }

    private var document: some View {
        NavigationStack {
            Group {
                if editing {
                    TextEditor(text: $text)
                        .font(.system(.body, design: .monospaced))
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .padding(.horizontal, 12)
                        .focused($focused)
                        .onAppear { focused = true }
                } else if text.isEmpty {
                    ContentUnavailableView("空白文档", systemImage: "doc.text",
                                           description: Text("轻点右上角的编辑按钮开始写作"))
                } else {
                    MarkdownPreview(source: text, welcome: current == welcomeURL).id(current)
                }
            }
            .navigationTitle(current?.deletingPathExtension().lastPathComponent ?? "Bo Markdown")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarLeading) {
                    Button("文档侧栏", systemImage: "sidebar.left") {
                        focused = false
                        sidebarVisible.toggle()
                    }
                    Menu {
                        Button("新建文档", systemImage: "square.and.pencil") {
                            attempt { try create("未命名", content: "", edit: true) }
                        }
                        Button("导入副本", systemImage: "folder") { importing = true }
                    } label: { Label("文档", systemImage: "folder") }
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
                        if editing { Text("预览") }
                        else { Label("编辑", systemImage: "square.and.pencil") }
                    }
                }
            }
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
        let url = DocumentNames.available(base.isEmpty ? "未命名" : base, in: folder)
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
        guard !context.coordinator.hasSource || context.coordinator.source != source else { return }
        context.coordinator.hasSource = true
        context.coordinator.welcome = welcome
        context.coordinator.source = source
        if context.coordinator.ready { context.coordinator.render(view) }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var source = ""
        var ready = false
        var hasSource = false
        var welcome = false

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            ready = true
            render(webView)
        }

        func render(_ view: WKWebView) {
            view.callAsyncJavaScript("await renderPreview(source, welcome); return true",
                                     arguments: ["source": source, "welcome": welcome], in: nil, in: .page) { result in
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
