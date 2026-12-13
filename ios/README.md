# Markdown Editor for iPhone

The iPhone app opens the most recent local document in preview mode. On first launch it creates a sample with inline fractions and a four-line calculation. The folder menu creates a document or imports a UTF-8 copy. Editing saves the copy locally. Use Share in preview to export the Markdown file.

Run `npm install` from the repository root, then open `ios/MarkdownEditor.xcodeproj` in Xcode. Select the MarkdownEditor scheme and an iPhone running iOS 17 or later. For a physical device, use a development team with access to the bundle identifier or set a personal identifier.

The build copies Marked, KaTeX, fonts and the shared renderer into the app. Rendering works offline. The iPhone app does not sync with the desktop library. Mermaid diagrams appear as source code and linked local images are not imported with a document.

Open a Markdown file from another app via the system Open In menu. The editor imports a local copy and previews it. Imports and saves derive the local filename from the first line, keeping letters, numbers and word spaces. An empty title keeps the existing name. Duplicate names receive a numeric suffix. The source document stays unchanged.

Run the filename tests with `swiftc ios/DocumentNames.swift ios/Tests/main.swift -o /tmp/test-names && /tmp/test-names`.
